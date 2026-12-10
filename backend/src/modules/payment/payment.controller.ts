import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ServiceResponse } from "../../common/models/service_response";
import { PaymentService } from "./payment.service";
import { CreatePaymentDto, SnapTransactionResponseDto } from "./dto/create-payment.dto";
import { MidtransNotificationDto, PaymentStatusDto } from "./dto/notification.dto";
import type { Request } from "express";
import type { RawBodyRequest } from "@nestjs/common";

@ApiTags("Payment")
@Controller("payment")
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post("create")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({ summary: "Create Midtrans Snap transaction for an order" })
  async createPayment(
    @Body() dto: CreatePaymentDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.paymentService.createSnapTransaction(dto);
    return ServiceResponse.success("Payment transaction created", data);
  }

  @Get("status/:orderId")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({ summary: "Check payment status for an order" })
  async getPaymentStatus(
    @Param("orderId") orderId: string,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.paymentService.getTransactionStatus(orderId);
    return ServiceResponse.success("Payment status retrieved", data);
  }

  @Post("notification")
  @ApiOperation({ summary: "Midtrans webhook notification handler" })
  async handleNotification(
    @Req() req: RawBodyRequest<Request>,
    @Body() notification: MidtransNotificationDto
  ) {
    // Log raw body for debugging
    this.paymentService["logger"].log(`Webhook received: ${JSON.stringify(notification)}`);
    
    const data = await this.paymentService.handleNotification(notification);
    return ServiceResponse.success("Notification processed", data);
  }

  @Get("client-key")
  @ApiOperation({ summary: "Get Midtrans client key for frontend" })
  async getClientKey() {
    const clientKey = this.paymentService["clientKey"];
    return ServiceResponse.success("Midtrans client key", { clientKey });
  }
}