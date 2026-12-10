import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as crypto from "crypto";
import axios, { AxiosInstance } from "axios";

import { CreatePaymentDto, SnapTransactionResponseDto } from "./dto/create-payment.dto";
import { MidtransNotificationDto, PaymentStatusDto } from "./dto/notification.dto";
import { OrdersService } from "../orders/orders.service";

@Injectable()
export class PaymentService implements OnModuleInit {
  private readonly logger = new Logger(PaymentService.name);
  private readonly isProduction: boolean;
  private readonly serverKey: string;
  private readonly clientKey: string;
  private readonly apiUrl: string;
  private readonly snapUrl: string;
  private httpClient: AxiosInstance;

  constructor(
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => OrdersService))
    private readonly ordersService: OrdersService
  ) {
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

    // Gunakan ID order lokal sebagai order_id Midtrans agar webhook
    // (yang hanya mengirim order_id) bisa memetakan kembali ke Order di DB.
    const orderId = dto.orderId;

    // Hitung gross_amount dari item_details agar selalu cocok (Midtrans validasi strict)
    const calculatedGrossAmount = dto.items?.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    ) ?? dto.grossAmount;

    const snapPayload = {
      transaction_details: {
        order_id: orderId,
        gross_amount: calculatedGrossAmount,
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
        finish: `${this.configService.get("FRONTEND_URL") || "http://localhost:3000"}/kasir/riwayat`,
        error: `${this.configService.get("FRONTEND_URL") || "http://localhost:3000"}/kasir`,
        pending: `${this.configService.get("FRONTEND_URL") || "http://localhost:3000"}/kasir/riwayat`,
      },
      expiry: {
        // Midtrans butuh format yyyy-MM-dd hh:mm:ss Z (mis. 2020-06-09 15:07:00 +0700).
        start_time: new Date(Date.now() + 7 * 60 * 60 * 1000)
          .toISOString()
          .replace("T", " ")
          .replace(/\.\d+Z$/, " +0700"),
        unit: "minutes",
        duration: 30,
      },
    };

    try {
      const response = await this.httpClient.post(this.snapUrl, snapPayload);

      // Midtrans membalas HTTP 200 walau kredensial salah; cek status_code/body.
      const token = response.data?.token;
      const redirectUrl = response.data?.redirect_url;
      if (!token) {
        const message =
          response.data?.status_message ||
          response.data?.error_messages?.join(", ") ||
          "Midtrans tidak mengembalikan token pembayaran (cek MIDTRANS_SERVER_KEY).";
        throw new BadRequestException(message);
      }

      return {
        orderId: orderId,
        redirectUrl,
        token,
      };
    } catch (error) {
      const err = error as any;
      this.logger.error(`Failed to create Snap transaction: ${err.message}`);
      if (err.response?.data) {
        throw new BadRequestException(
          err.response.data.error_messages?.join(", ") ||
            err.response.data.status_message ||
            "Failed to create payment transaction"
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

    const paymentStatus = this.mapToPaymentStatus(notification);
    const isSuccess = this.isPaymentSuccessful(paymentStatus);
    const paymentStatusString = this.getPaymentStatusFromTransaction(
      paymentStatus.transactionStatus,
      paymentStatus.fraudStatus
    );

    // Extract order ID from Midtrans order_id (format: ORDER-timestamp-random)
    const orderId = paymentStatus.orderId;

    try {
      if (isSuccess && paymentStatusString === "paid") {
        // Payment successful - update order with payment info and process inventory
        await this.ordersService.handlePaymentSuccess(orderId, {
          midtransTransactionId: paymentStatus.midtransTransactionId,
          midtransOrderId: notification.order_id,
          paymentMethod: paymentStatus.paymentType,
          paidAmount: paymentStatus.grossAmount,
        }, "system"); // Using "system" as userId for webhook
        this.logger.log(`Order ${orderId} payment success processed`);
      } else if (!isSuccess && (paymentStatusString === "failed" || paymentStatusString === "expired")) {
        // Payment failed/expired - update order payment status
        await this.ordersService.handlePaymentFailure(orderId, {
          midtransTransactionId: paymentStatus.midtransTransactionId,
          midtransOrderId: notification.order_id,
          failureReason: `${paymentStatus.transactionStatus}:${paymentStatus.fraudStatus}`,
        }, "system");
        this.logger.log(`Order ${orderId} payment failure processed`);
      } else {
        // Pending or other status - just log
        this.logger.log(`Order ${orderId} payment status: ${paymentStatusString}`);
      }
    } catch (error) {
      const err = error as Error;
      this.logger.error(`Failed to update order ${orderId} from webhook: ${err.message}`);
      // Don't throw here - Midtrans expects 200 OK for webhook
    }

    return paymentStatus;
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