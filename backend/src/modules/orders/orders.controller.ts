import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ServiceResponse } from "../../common/models/service_response";
import { OrdersService } from "./orders.service";
import { CreateOrderDto } from "./dto/create-order.dto";
import { UpdateOrderStatusDto } from "./dto/update-order-status.dto";

import {
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from "class-validator";

export class PaymentSuccessDto {
  @IsString()
  midtransTransactionId!: string;

  @IsString()
  midtransOrderId!: string;

  @IsString()
  paymentMethod!: string;

  @IsNumber()
  @Min(0)
  paidAmount!: number;
}

export class PaymentFailureDto {
  @IsString()
  midtransTransactionId!: string;

  @IsString()
  midtransOrderId!: string;

  @IsOptional()
  @IsString()
  failureReason?: string;
}

@ApiTags("Orders")
@Controller("orders")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth("JWT-auth")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: "Ambil daftar seluruh riwayat pesanan/transaksi toko" })
  async findAll(@CurrentUser("id") userId: string) {
    const data = await this.ordersService.findAll(userId);
    return ServiceResponse.success("Daftar pesanan berhasil dimuat", data);
  }

  @Get("stats/today")
  @ApiOperation({ summary: "Ambil statistik performa kasir (POS) hari ini" })
  async getTodayStats(@CurrentUser("id") userId: string) {
    const data = await this.ordersService.getTodayStats(userId);
    return ServiceResponse.success("Statistik kasir hari ini berhasil dimuat", data);
  }

  @Patch(":id/status")
  @ApiOperation({
    summary: "Ubah status pesanan (kirim ke Kitchen & Barista / selesai)",
  })
  async updateStatus(
    @Param("id") id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.ordersService.updateStatus(id, dto.status, userId);
    return ServiceResponse.success("Status pesanan berhasil diperbarui", data);
  }

  @Get(":id")
  @ApiOperation({ summary: "Ambil detail nota pesanan kasir" })
  async findOne(@Param("id") id: string, @CurrentUser("id") userId: string) {
    const data = await this.ordersService.findOne(id, userId);
    return ServiceResponse.success("Detail pesanan berhasil dimuat", data);
  }

  @Post()
  @ApiOperation({ summary: "Proses transaksi kasir baru (potong stok bahan otomatis)" })
  async create(
    @Body() dto: CreateOrderDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.ordersService.create(dto, userId);
    return ServiceResponse.success("Transaksi penjualan berhasil dicatat", data);
  }

  @Post(":id/payment-success")
  @ApiOperation({ summary: "Handle payment success callback" })
  async handlePaymentSuccess(
    @Param("id") id: string,
    @Body() dto: PaymentSuccessDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.ordersService.handlePaymentSuccess(id, dto, userId);
    return ServiceResponse.success("Payment success processed", data);
  }

  @Post(":id/payment-failure")
  @ApiOperation({ summary: "Handle payment failure callback" })
  async handlePaymentFailure(
    @Param("id") id: string,
    @Body() dto: PaymentFailureDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.ordersService.handlePaymentFailure(id, dto, userId);
    return ServiceResponse.success("Payment failure processed", data);
  }
}
