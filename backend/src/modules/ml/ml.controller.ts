import {
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
  Body,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ServiceResponse } from '../../common/models/service_response';
import { MlService, PredictionResponse, ProductPrediction, SupplierAlert } from './ml.service';

@ApiTags('ML - Stock Prediction')
@Controller('ml')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class MlController {
  constructor(private readonly mlService: MlService) {}

  @Get('health')
  @ApiOperation({ summary: 'Check ML service health' })
  async healthCheck() {
    const health = await this.mlService.healthCheck();
    return ServiceResponse.success('ML service health check', health);
  }

  @Get('stock-prediction')
  @ApiOperation({ summary: 'Get stock predictions for all products' })
  @ApiQuery({ name: 'horizon', required: false, type: Number, description: 'Prediction horizon in days (default: 30)' })
  @ApiQuery({ name: 'productIds', required: false, type: String, description: 'Comma-separated product IDs' })
  async getStockPredictions(
    @CurrentUser('id') userId: string,
    @Query('horizon') horizon?: number,
    @Query('productIds') productIds?: string,
  ): Promise<any> {
    const horizonDays = horizon || 30;
    const ids = productIds ? productIds.split(',') : undefined;
    
    const result = await this.mlService.getStockPredictions(userId, horizonDays, ids);
    return ServiceResponse.success('Prediksi stok berhasil dibuat', result);
  }

  @Get('supplier-alerts')
  @ApiOperation({ summary: 'Get supplier stock alerts' })
  async getSupplierAlerts(): Promise<any> {
    const alerts = await this.mlService.getSupplierAlerts();
    return ServiceResponse.success('Supplier alerts berhasil dimuat', { alerts });
  }

  @Get('products')
  @ApiOperation({ summary: 'Get available products for prediction' })
  async getProducts(@CurrentUser('id') userId: string): Promise<any> {
    const products = await this.mlService.getAvailableProducts(userId);
    return ServiceResponse.success('Daftar produk untuk prediksi', { products });
  }

  @Post('train')
  @ApiOperation({ summary: 'Trigger ML model retraining' })
  async triggerTraining(): Promise<any> {
    const result = await this.mlService.triggerTraining();
    return ServiceResponse.success('Pelatihan model dimulai', result);
  }

  @Post('data/regenerate')
  @ApiOperation({ summary: 'Regenerate dummy data and retrain models' })
  async regenerateData(): Promise<any> {
    const result = await this.mlService.regenerateDataAndTrain();
    return ServiceResponse.success('Data dummy digenerate ulang dan model dilatih ulang', result);
  }
}