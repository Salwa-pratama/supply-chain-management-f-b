import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as crypto from "crypto";
import axios, { AxiosInstance } from "axios";

import { CreatePaymentDto, SnapTransactionResponseDto } from "./dto/create-payment.dto";
import { MidtransNotificationDto, PaymentStatusDto } from "./dto/notification.dto";

@Injectable()
export class PaymentService implements OnModuleInit {
  private readonly logger = new Logger(PaymentService.name);
  private readonly isProduction: boolean;
  private readonly serverKey: string;
  private readonly clientKey: string;
  private readonly apiUrl: string;
  private readonly snapUrl: string;
  private httpClient: AxiosInstance;

  constructor(private readonly configService: ConfigService) {
    this.isProduction = this.configService.get<string>("NODE_ENV") === "production";
    this.serverKey = this.configService.get<string>("MIDTRANS_SERVER_KEY") || "";
    this.clientKey = this.configService.get<string>("MIDTRANS_CLIENT_KEY") || "";
    this.apiUrl = this.isProduction
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com";
    this.snapUrl = this.isProduction
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions";

    this.httpClient = axios.create({
      baseURL: this.apiUrl,
      timeout: 30000,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      auth: {
        username: this.serverKey,
        password: "",
      },
    });
  }

  onModuleInit() {
    if (!this.serverKey || !this.clientKey) {
      this.logger.warn("Midtrans keys not configured. Payment module will not work properly.");
    } else {
      this.logger.log(`Payment service initialized (${this.isProduction ? "production" : "sandbox"})`);
    }
  }

  private generateSignatureKey(orderId: string, statusCode: string, grossAmount: string): string {
    const input = `${orderId}${statusCode}${grossAmount}${this.serverKey}`;
    return crypto.createHash("sha512").update(input).digest("hex");
  }

  verifySignature(notification: MidtransNotificationDto): boolean {
    const expectedSignature = this.generateSignatureKey(
      notification.order_id,
      notification.status_code,
      notification.gross_amount
    );
    return expectedSignature === notification.signature_key;
  }

  async createSnapTransaction(dto: CreatePaymentDto): Promise<SnapTransactionResponseDto> {
    if (!this.serverKey || !this.clientKey) {
      throw new BadRequestException("Midtrans configuration is missing");
    }

    const orderId = `ORDER-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    const snapPayload = {
      transaction_details: {
        order_id: orderId,
        gross_amount: dto.grossAmount,
      },
      customer_details: {
        first_name: dto.customerName?.split(" ")[0] || "Customer",
        last_name: dto.customerName?.split(" ").slice(1).join(" ") || "",
        email: dto.customerEmail || "customer@example.com",
        phone: dto.customerPhone || "",
      },
      item_details: dto.items?.map((item) => ({
        id: item.productId,
        price: item.price,
        quantity: item.quantity,
        name: `Product ${item.productId}`,
      })) || [],
      callbacks: {
        finish: `${this.configService.get("FRONTEND_URL") || "http://localhost:3000"}/payment/finish`,
        error: `${this.configService.get("FRONTEND_URL") || "http://localhost:3000"}/payment/error`,
        pending: `${this.configService.get("FRONTEND_URL") || "http://localhost:3000"}/payment/pending`,
      },
      expiry: {
        start_time: new Date().toISOString().replace("T", " ").split(".")[0],
        unit: "minutes",
        duration: 30,
      },
    };

    try {
      const response = await this.httpClient.post("/v2/token", snapPayload);
      
      return {
        orderId: orderId,
        redirectUrl: response.data.redirect_url,
        token: response.data.token,
      };
    } catch (error) {
      const err = error as any;
      this.logger.error(`Failed to create Snap transaction: ${err.message}`);
      if (err.response?.data) {
        throw new BadRequestException(
          err.response.data.error_messages?.join(", ") || "Failed to create payment transaction"
        );
      }
      throw new BadRequestException("Failed to create payment transaction");
    }
  }

  async getTransactionStatus(orderId: string): Promise<PaymentStatusDto> {
    try {
      const response = await this.httpClient.get(`/v2/${orderId}/status`);
      const data = response.data;
      
      return this.mapToPaymentStatus(data);
    } catch (error) {
      const err = error as Error;
      this.logger.error(`Failed to get transaction status: ${err.message}`);
      throw new BadRequestException("Failed to retrieve transaction status");
    }
  }

  async handleNotification(notification: MidtransNotificationDto): Promise<PaymentStatusDto> {
    // Verify signature
    if (!this.verifySignature(notification)) {
      this.logger.warn(`Invalid signature for order ${notification.order_id}`);
      throw new BadRequestException("Invalid signature");
    }

    this.logger.log(`Received notification for order ${notification.order_id}: ${notification.transaction_status}`);

    return this.mapToPaymentStatus(notification);
  }

  private mapToPaymentStatus(data: MidtransNotificationDto): PaymentStatusDto {
    // Extract order ID from Midtrans order_id (format: ORDER-timestamp-random)
    const orderId = data.order_id.startsWith("ORDER-") 
      ? data.order_id 
      : data.order_id;

    return {
      orderId,
      transactionStatus: data.transaction_status,
      fraudStatus: data.fraud_status,
      midtransTransactionId: data.transaction_id,
      grossAmount: parseInt(data.gross_amount, 10),
      paymentType: data.payment_type,
      transactionTime: data.transaction_time,
      rawNotification: data,
    };
  }

  // Determine if payment is successful
  isPaymentSuccessful(status: PaymentStatusDto): boolean {
    return (
      status.transactionStatus === "settlement" ||
      status.transactionStatus === "capture"
    ) && status.fraudStatus !== "deny";
  }

  // Get payment status for order
  getPaymentStatusFromTransaction(status: string, fraudStatus: string): string {
    if (status === "settlement" || status === "capture") {
      return fraudStatus === "deny" ? "failed" : "paid";
    }
    if (status === "pending") {
      return "pending";
    }
    if (status === "deny" || status === "cancel" || status === "expire") {
      return "failed";
    }
    return "pending";
  }
}