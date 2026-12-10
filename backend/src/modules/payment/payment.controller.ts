import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ServiceResponse } from '../../common/models/service_response';
import { PaymentService, MidtransNotification } from './payment.service';
import { OrdersService } from '../orders/orders.service';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('Payment - Midtrans')
@Controller('payment')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly ordersService: OrdersService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('create-transaction')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create Midtrans Snap transaction for QRIS payment' })
  async createTransaction(
    @CurrentUser('id') userId: string,
    @Body() dto: {
      orderId: string;
      amount: number;
      customerName: string;
      customerEmail: string;
      customerPhone?: string;
      items: { id: string; name: string; price: number; quantity: number }[];
    },
  ) {
    // Verify order exists and belongs to user's business
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { orderItems: { include: { product: true } } },
    });

    if (!order) {
      throw new BadRequestException('Order not found');
    }

    const businessId = await this.ordersService['businessService'].getBusinessForUser(userId);
    if (order.businessId !== businessId) {
      throw new BadRequestException('Unauthorized');
    }

    // Only allow for pending orders
    if (order.status !== 'pending') {
      throw new BadRequestException('Order is not in pending status');
    }

    const result = await this.paymentService.createSnapTransaction(
      dto.orderId,
      dto.amount,
      {
        name: dto.customerName,
        email: dto.customerEmail,
        phone: dto.customerPhone,
      },
      dto.items,
    );

    // Update order with midtrans order ID
    await this.prisma.order.update({
      where: { id: dto.orderId },
      data: { midtransOrderId: dto.orderId },
    });

    return ServiceResponse.success('Midtrans Snap transaction created', result);
  }

  @Post('notification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Handle Midtrans payment notification (webhook)' })
  async handleNotification(
    @Req() req: RawBodyRequest<Request>,
    @Body() notification: MidtransNotification,
  ) {
    // This endpoint should be accessible without JWT (Midtrans callback)
    // In production, verify IP whitelist or signature
    await this.paymentService.handleNotification(notification);
    return ServiceResponse.success('Notification processed', { received: true });
  }

  @Get('status/:orderId')
  @ApiOperation({ summary: 'Get payment status for an order' })
  async getPaymentStatus(@Param('orderId') orderId: string) {
    const status = await this.paymentService.getPaymentStatus(orderId);
    return ServiceResponse.success('Payment status retrieved', status);
  }

  @Get('client-key')
  @ApiOperation({ summary: 'Get Midtrans client key for frontend' })
  async getClientKey() {
    const clientKey = await this.paymentService.getClientKey();
    return ServiceResponse.success('Midtrans client key', { clientKey });
  }

  @Get('midtrans-status/:orderId')
  @ApiOperation({ summary: 'Get Midtrans transaction status directly' })
  async getMidtransStatus(@Param('orderId') orderId: string) {
    const status = await this.paymentService.getMidtransStatus(orderId);
    return ServiceResponse.success('Midtrans status retrieved', status);
  }
}

// Need to import BadRequestException
import { BadRequestException } from '@nestjs/common';