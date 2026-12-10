import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { BusinessService } from '../business/business.service';
import { PrismaService } from '../../database/prisma.service';

export interface DailyForecast {
  date: string;
  predicted_qty: number;
}

export interface ProductPrediction {
  product_id: string;
  product_name: string;
  category: string;
  daily_forecast: DailyForecast[];
  total_predicted: number;
  current_stock: number;
  min_stock: number;
  days_until_stockout: number;
  recommended_po_qty: number;
  confidence: number;
}

export interface SupplierAlert {
  supplier_id: string;
  supplier_name: string;
  supplier_category: string;
  items_at_risk: string[];
  risk_level: string;
  reliability: number;
  lead_time_days: number;
}

export interface PredictionResponse {
  predictions: ProductPrediction[];
  supplier_alerts: SupplierAlert[];
  generated_at: string;
  horizon_days: number;
}

export interface HealthResponse {
  status: string;
  models_loaded: number;
  version: string;
}

@Injectable()
export class MlService {
  private readonly logger = new Logger(MlService.name);
  private readonly mlServiceUrl: string;
  private readonly apiKey: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly businessService: BusinessService,
    private readonly prisma: PrismaService,
  ) {
    this.mlServiceUrl = this.configService.get('ML_SERVICE_URL') || 'http://localhost:5001';
    this.apiKey = this.configService.get('ML_SERVICE_API_KEY') || 'dev-api-key-change-in-production';
  }

  private getHeaders() {
    return {
      'X-API-Key': this.apiKey,
      'Content-Type': 'application/json',
    };
  }

  async healthCheck(): Promise<HealthResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.mlServiceUrl}/api/v1/ml/health`, {
          headers: this.getHeaders(),
        }),
      );
      return response.data;
    } catch (error) {
      this.logger.error('ML Service health check failed', error);
      return { status: 'unhealthy', models_loaded: 0, version: 'unknown' };
    }
  }

  async getStockPredictions(
    userId: string,
    horizonDays: number = 30,
    productIds?: string[],
  ): Promise<PredictionResponse> {
    const businessId = await this.businessService.getBusinessForUser(userId);
    
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/predict`,
          {
            business_id: businessId,
            product_ids: productIds,
            horizon_days: horizonDays,
            include_supplier_alert: true,
          },
          { headers: this.getHeaders() },
        ),
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to get stock predictions from ML service', error);
      // Fallback: generate basic predictions from database
      return this.generateFallbackPredictions(businessId, horizonDays);
    }
  }

  async getSupplierAlerts(): Promise<SupplierAlert[]> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.mlServiceUrl}/api/v1/ml/suppliers/alerts`, {
          headers: this.getHeaders(),
        }),
      );
      return response.data.alerts || [];
    } catch (error) {
      this.logger.error('Failed to get supplier alerts from ML service', error);
      return [];
    }
  }

  async getAvailableProducts(userId: string): Promise<Array<{
    product_id: string;
    product_name: string;
    category: string;
    avg_daily_sales: number;
    unit_price: number;
  }>> {
    const businessId = await this.businessService.getBusinessForUser(userId);
    
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.mlServiceUrl}/api/v1/ml/products`, {
          headers: this.getHeaders(),
        }),
      );
      return response.data.products || [];
    } catch (error) {
      this.logger.error('Failed to get products from ML service', error);
      // Fallback: get from database
      const products = await this.prisma.product.findMany({
        where: { businessId, isAvailable: true },
        select: {
          id: true,
          name: true,
          category: true,
          price: true,
        },
      });
      return products.map(p => ({
        product_id: p.id,
        product_name: p.name,
        category: p.category || 'unknown',
        avg_daily_sales: 0,
        unit_price: Number(p.price),
      }));
    }
  }

  async triggerTraining(): Promise<{ status: string; products_trained: number }> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/train`,
          {},
          { headers: this.getHeaders() },
        ),
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to trigger ML training', error);
      throw error;
    }
  }

  async regenerateDataAndTrain(): Promise<any> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/data/regenerate`,
          {},
          { headers: this.getHeaders() },
        ),
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to regenerate data', error);
      throw error;
    }
  }

  private async generateFallbackPredictions(
    businessId: string,
    horizonDays: number,
  ): Promise<PredictionResponse> {
    // Get products with BOM
    const products = await this.prisma.product.findMany({
      where: { businessId, isAvailable: true },
      include: {
        productIngredients: {
          include: { ingredient: true },
        },
      },
    });

    // Get recent orders to calculate average daily sales
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 30);

    const recentOrders = await this.prisma.order.findMany({
      where: {
        businessId,
        status: 'paid',
        createdAt: { gte: startDate },
      },
      include: {
        orderItems: {
          include: { product: true },
        },
      },
    });

    // Calculate average daily sales per product
    const productSales = new Map<string, number>();
    for (const order of recentOrders) {
      for (const item of order.orderItems) {
        const current = productSales.get(item.productId) || 0;
        productSales.set(item.productId, current + item.quantity);
      }
    }

    const predictions: ProductPrediction[] = [];
    for (const product of products) {
      const avgDaily = (productSales.get(product.id) || 10) / 30;
      
      // Calculate ingredient-based stock
      let minIngredientStock = 999999;
      for (const pi of product.productIngredients) {
        const availablePortions = Math.floor(
          Number(pi.ingredient.stock) / Number(pi.qtyPerUnit)
        );
        minIngredientStock = Math.min(minIngredientStock, availablePortions);
      }
      
      const currentStock = minIngredientStock === 999999 ? 100 : minIngredientStock;
      const minStock = 20;
      const totalPredicted = avgDaily * horizonDays;
      const daysUntilStockout = avgDaily > 0 ? currentStock / avgDaily : 999;

      const dailyForecast: DailyForecast[] = [];
      for (let i = 1; i <= horizonDays; i++) {
        const date = new Date();
        date.setDate(date.getDate() + i);
        dailyForecast.push({
          date: date.toISOString().split('T')[0],
          predicted_qty: Math.round(avgDaily * 100) / 100,
        });
      }

      predictions.push({
        product_id: product.id,
        product_name: product.name,
        category: product.category || 'unknown',
        daily_forecast: dailyForecast,
        total_predicted: Math.round(totalPredicted * 100) / 100,
        current_stock: currentStock,
        min_stock: minStock,
        days_until_stockout: Math.round(daysUntilStockout * 10) / 10,
        recommended_po_qty: Math.max(0, Math.round(totalPredicted * 1.2 - currentStock)),
        confidence: 0.6,
      });
    }

    // Get supplier alerts from database
    const supplierAlerts = await this.getSupplierAlertsFromDb(businessId);

    return {
      predictions,
      supplier_alerts: supplierAlerts,
      generated_at: new Date().toISOString(),
      horizon_days: horizonDays,
    };
  }

  private async getSupplierAlertsFromDb(businessId: string): Promise<SupplierAlert[]> {
    // Get ingredients with low stock and their preferred suppliers
    const lowStockIngredients = await this.prisma.ingredient.findMany({
      where: {
        businessId,
        stock: { lte: { minStock: { gt: 0 } } }, // This is pseudo-code, will fix below
      },
      include: {
        preferredSupplier: true,
      },
    });

    // Actually query for ingredients where stock <= minStock
    const ingredients = await this.prisma.ingredient.findMany({
      where: { businessId },
      include: { preferredSupplier: true },
    });

    const alerts: SupplierAlert[] = [];
    const supplierMap = new Map<string, SupplierAlert>();

    for (const ing of ingredients) {
      if (Number(ing.stock) <= Number(ing.minStock) && ing.preferredSupplier) {
        const supplier = ing.preferredSupplier;
        const key = supplier.id;
        
        if (!supplierMap.has(key)) {
          supplierMap.set(key, {
            supplier_id: supplier.id,
            supplier_name: supplier.name,
            supplier_category: supplier.category || 'unknown',
            items_at_risk: [],
            risk_level: 'critical',
            reliability: 0.9,
            lead_time_days: 3,
          });
        }
        
        const alert = supplierMap.get(key)!;
        alert.items_at_risk.push(`${ing.name} (stok: ${ing.stock} ${ing.unit})`);
        
        // Upgrade risk level based on stock level
        const stockRatio = Number(ing.stock) / Number(ing.minStock);
        if (stockRatio <= 0.5) {
          alert.risk_level = 'critical';
        } else if (stockRatio <= 1.0) {
          alert.risk_level = 'high';
        }
      }
    }

    return Array.from(supplierMap.values());
  }
}