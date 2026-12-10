import { HttpService } from '@nestjs/axios';
import { Injectable, Logger, BadRequestException, ConfigService } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { OrdersService } from '../orders/orders.service';

export interface MidtransSnapResponse {
  token: string;
  redirect_url: string;
}

export interface MidtransNotification {
  transaction_time: string;
  transaction_status: string;
  transaction_id: string;
  status_message: string;
  status_code: string;
  signature_key: string;
  payment_type: string;
  order_id: string;
  merchant_id: string;
  gross_amount: string;
  fraud_status: string;
  currency: string;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly serverKey: string;
  private readonly clientKey: string;
  private readonly isProduction: boolean;
  private readonly midtransBaseUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly ordersService: OrdersService,
  ) {
    this.serverKey = this.configService.get('MIDTRANS_SERVER_KEY') || '';
    this.clientKey = this.configService.get('MIDTRANS_CLIENT_KEY') || '';
    this.isProduction = this.configService.get('MIDTRANS_IS_PRODUCTION') === 'true';
    this.midtransBaseUrl = this.isProduction
      ? 'https://app.midtrans.com'
      : 'https://app.sandbox.midtrans.com';
  }

  private getAuthHeader(): string {
    const auth = Buffer.from(`${this.serverKey}:`).toString('base64');
    return `Basic ${auth}`;
  }

  private verifySignature(notification: MidtransNotification): boolean {
    const { order_id, status_code, gross_amount, signature_key } = notification;
    const hash = crypto
      .createHash('sha512')
      .update(`${order_id}${status_code}${gross_amount}${this.serverKey}`)
      .digest('hex');
    return hash === signature_key;
  }

  async createSnapTransaction(
    orderId: string,
    amount: number,
    customerDetails: { name: string; email: string; phone?: string },
    orderDetails: { id: string; name: string; price: number; quantity: number }[],
  ): Promise<MidtransSnapResponse> {
    if (!this.serverKey) {
      throw new BadRequestException('Midtrans server key not configured');
    }

    const payload = {
      transaction_details: {
        order_id: orderId,
        gross_amount: Math.round(amount),
      },
      customer_details: {
        first_name: customerDetails.name,
        email: customerDetails.email,
        phone: customerDetails.phone,
      },
      item_details: orderDetails.map(item => ({
        id: item.id,
        price: item.price,
        quantity: item.quantity,
        name: item.name,
      })),
      callbacks: {
        finish: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/kasir/finish`,
        error: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/kasir/error`,
        pending: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/kasir/pending`,
      },
      expiry: {
        start_time: new Date().toISOString().replace('T', ' ').split('.')[0],
        unit: 'minutes',
        duration: 30,
      },
    };

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.midtransBaseUrl}/snap/v1/transactions`,
          payload,
          {
            headers: {
              Authorization: this.getAuthHeader(),
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
          },
        ),
      );

      return {
        token: response.data.token,
        redirect_url: response.data.redirect_url,
      };
    } catch (error) {
      this.logger.error('Failed to create Midtrans Snap transaction', error);
      throw new BadRequestException('Failed to create payment transaction');
    }
  }

  async handleNotification(notification: MidtransNotification): Promise<void> {
    // Verify signature
    if (!this.verifySignature(notification)) {
      this.logger.warn('Invalid Midtrans signature', { order_id: notification.order_id });
      throw new BadRequestException('Invalid signature');
    }

    const { order_id, transaction_status, transaction_id, fraud_status, payment_type } = notification;

    // Find order by midtransOrderId or orderId
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [
          { midtransOrderId: order_id },
          { id: order_id },
        ],
      },
    });

    if (!order) {
      this.logger.warn('Order not found for Midtrans notification', { order_id });
      return;
    }

    // Map Midtrans status to our payment status
    let paymentStatus: string;
    let orderStatus: string;

    switch (transaction_status) {
      case 'capture':
      case 'settlement':
        paymentStatus = 'success';
        orderStatus = 'paid';
        break;
      case 'pending':
        paymentStatus = 'pending';
        orderStatus = 'pending';
        break;
      case 'deny':
      case 'cancel':
      case 'expire':
        paymentStatus = 'failed';
        orderStatus = 'cancelled';
        break;
      default:
        paymentStatus = 'pending';
        orderStatus = 'pending';
    }

    // Update order with payment info
    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        midtransOrderId: order_id,
        midtransTransactionId: transaction_id,
        paymentStatus,
        status: orderStatus,
        paymentMethod: payment_type || order.paymentMethod,
      },
    });

    // If payment successful and order was pending, deduct stock
    if (paymentStatus === 'success' && order.status === 'pending') {
      try {
        await this.ordersService.updateStatus(order.id, 'paid', order.createdById || '');
      } catch (error) {
        this.logger.error('Failed to update order status after payment', error);
      }
    }

    this.logger.log(`Payment updated for order ${order.id}: ${paymentStatus}`);
  }

  async getPaymentStatus(orderId: string): Promise<{
    paymentStatus: string;
    midtransTransactionId: string | null;
  }> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { paymentStatus: true, midtransTransactionId: true },
    });

    if (!order) {
      throw new BadRequestException('Order not found');
    }

    return {
      paymentStatus: order.paymentStatus || 'pending',
      midtransTransactionId: order.midtransTransactionId,
    };
  }

  async getClientKey(): Promise<string> {
    return this.clientKey;
  }

  async getMidtransStatus(orderId: string): Promise<any> {
    if (!this.serverKey) {
      throw new BadRequestException('Midtrans server key not configured');
    }

    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.midtransBaseUrl}/v2/${orderId}/status`,
          {
            headers: {
              Authorization: this.getAuthHeader(),
            },
          },
        ),
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to get Midtrans status', error);
      throw new BadRequestException('Failed to get payment status');
    }
  }
}