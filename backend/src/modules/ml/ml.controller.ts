import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ServiceResponse } from "../../common/models/service_response";
import { MlService } from "./ml.service";
import {
  StockPredictionRequestDto,
  BatchStockPredictionResponseDto,
  StockPredictionItemDto,
  StockPredictionResponseItemDto,
} from "./dto/stock-prediction.dto";
import {
  SupplierAlertRequestDto,
  BatchSupplierAlertResponseDto,
  SupplierAlertItemDto,
  SupplierAlertResponseItemDto,
} from "./dto/supplier-alert.dto";
import { ProductsResponseDto, ProductInfoDto } from "./dto/product.dto";

@ApiTags("ML")
@Controller("ml")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth("JWT-auth")
export class MlController {
  constructor(private readonly mlService: MlService) {}

  @Get("health")
  @ApiOperation({ summary: "Check ML service health and model status" })
  async healthCheck() {
    const data = await this.mlService.healthCheck();
    return ServiceResponse.success("ML service health check", data);
  }

  @Get("stock-prediction")
  @ApiOperation({
    summary: "Prediksi kebutuhan stok (owner) - menarik data dari DB otomatis",
  })
  @ApiQuery({ name: "horizon", required: false, type: Number, example: 30 })
  async getOwnerStockPredictions(
    @CurrentUser("id") userId: string,
    @Query("horizon", new DefaultValuePipe(30), ParseIntPipe) horizon: number
  ) {
    const data = await this.mlService.getOwnerStockPredictions(userId, horizon);
    return ServiceResponse.success("Prediksi kebutuhan stok berhasil dibuat", data);
  }

  @Get("supplier-alerts")
  @ApiOperation({ summary: "Alert pemasok berisiko (owner)" })
  async getOwnerSupplierAlerts(@CurrentUser("id") userId: string) {
    const data = await this.mlService.getOwnerStockPredictions(userId, 30);
    return ServiceResponse.success("Alert pemasok berhasil dimuat", {
      alerts: data.supplier_alerts,
    });
  }

  @Post("stock-prediction")
  @ApiOperation({ summary: "Get stock predictions for multiple products" })
  async predictStock(
    @Body() dto: StockPredictionRequestDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.mlService.predictStock(dto);
    return ServiceResponse.success("Stock predictions generated", data);
  }

  @Post("stock-prediction/single")
  @ApiOperation({ summary: "Get stock prediction for a single product" })
  async predictSingleStock(
    @Body() dto: StockPredictionItemDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.mlService.predictSingleStock(dto);
    return ServiceResponse.success("Stock prediction generated", data);
  }

  @Post("supplier-alerts")
  @ApiOperation({ summary: "Get supplier risk alerts for multiple suppliers" })
  async getSupplierAlerts(
    @Body() dto: SupplierAlertRequestDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.mlService.getSupplierAlerts(dto);
    return ServiceResponse.success("Supplier alerts generated", data);
  }

  @Post("supplier-alerts/single")
  @ApiOperation({ summary: "Get supplier risk alert for a single supplier" })
  async getSingleSupplierAlert(
    @Body() dto: SupplierAlertItemDto,
    @CurrentUser("id") userId: string
  ) {
    const data = await this.mlService.getSingleSupplierAlert(dto);
    return ServiceResponse.success("Supplier alert generated", data);
  }

  @Get("products")
  @ApiOperation({ summary: "Get all products with stock info from ML service" })
  async getProducts(
    @CurrentUser("id") userId: string
  ) {
    const data = await this.mlService.getProducts();
    return ServiceResponse.success("Products retrieved from ML service", data);
  }

  @Post("train")
  @ApiOperation({ summary: "Trigger ML model training with synthetic data" })
  async trainModels(
    @Body() body: { nSamples?: number },
    @CurrentUser("id") userId: string
  ) {
    const data = await this.mlService.trainModels(body.nSamples || 2000);
    return ServiceResponse.success("Models trained successfully", data);
  }
}