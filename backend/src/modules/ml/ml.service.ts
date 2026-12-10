import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { AxiosError } from "axios";

import {
  StockPredictionItemDto,
  StockPredictionRequestDto,
  StockPredictionResponseItemDto,
  BatchStockPredictionResponseDto,
} from "./dto/stock-prediction.dto";
import {
  SupplierAlertItemDto,
  SupplierAlertRequestDto,
  SupplierAlertResponseItemDto,
  BatchSupplierAlertResponseDto,
} from "./dto/supplier-alert.dto";
import { ProductInfoDto, ProductsResponseDto } from "./dto/product.dto";
import { PrismaService } from "../../database/prisma.service";
import { BusinessService } from "../business/business.service";

export interface OwnerPredictionRow {
  product_id: string;
  product_name: string;
  category: string;
  unit: string;
  current_stock: number;
  min_stock: number;
  total_predicted: number;
  prediction_horizon_days: number;
  recommended_reorder_point: number;
  recommended_po_qty: number;
  confidence: number;
  risk_level: string;
}

export interface OwnerSupplierAlertRow {
  supplier_id: string;
  supplier_name: string;
  category: string;
  risk_score: number;
  risk_level: string;
  alert_type: string;
  recommended_action: string;
  estimated_days_to_stockout?: number;
}

@Injectable()
export class MlService implements OnModuleInit {
  private readonly logger = new Logger(MlService.name);
  private readonly mlServiceUrl: string;
  private readonly apiKey: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly businessService: BusinessService
  ) {
    this.mlServiceUrl = this.configService.get<string>("ML_SERVICE_URL") || "http://localhost:5001";
    this.apiKey = this.configService.get<string>("ML_SERVICE_API_KEY") || "dev-secret-key-change-in-production";
  }

  async onModuleInit() {
    // Test connection to ML service on startup
    try {
      await this.healthCheck();
      this.logger.log(`ML Service connected at ${this.mlServiceUrl}`);
    } catch (error) {
      const err = error as Error;
      this.logger.warn(`ML Service not available at startup: ${err.message}`);
    }
  }

  private getHeaders() {
    return {
      "X-API-Key": this.apiKey,
      "Content-Type": "application/json",
    };
  }

  private async handleError(error: unknown, context: string): Promise<never> {
    if (error instanceof AxiosError) {
      const status = error.response?.status || HttpStatus.INTERNAL_SERVER_ERROR;
      const message = (error.response?.data as any)?.message || error.message;
      this.logger.error(`${context}: ${message}`);
      throw new HttpException(message, status);
    }
    const err = error as Error;
    this.logger.error(`${context}: ${err.message}`);
    throw new HttpException("Internal server error", HttpStatus.INTERNAL_SERVER_ERROR);
  }

  async healthCheck(): Promise<{ status: string; models_loaded: Record<string, boolean> }> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.mlServiceUrl}/api/v1/ml/health`, {
          headers: this.getHeaders(),
          timeout: 5000,
        })
      );
      return (response as any).data;
    } catch (error) {
      return this.handleError(error, "Health check failed");
    }
  }

  /** Flask ML service memakai snake_case; NestJS DTO memakai camelCase. */
  private toFlaskPrediction(dto: StockPredictionItemDto) {
    return {
      product_id: dto.productId,
      category: dto.category,
      current_stock: dto.currentStock,
      min_stock: dto.minStock,
      supplier_id: dto.supplierId,
      supplier_reliability: dto.supplierReliability,
      lead_time_days: dto.leadTimeDays,
      days_since_last_order: dto.daysSinceLastOrder,
      prediction_horizon_days: Math.min(
        30,
        Math.max(1, dto.predictionHorizonDays ?? 7)
      ),
    };
  }

  private fromFlaskPrediction(raw: any): StockPredictionResponseItemDto {
    return {
      productId: raw.product_id,
      predictedDemand: raw.predicted_demand,
      predictionHorizonDays: raw.prediction_horizon_days,
      confidenceScore: raw.confidence_score,
      recommendedReorderPoint: raw.recommended_reorder_point,
      recommendedOrderQuantity: raw.recommended_order_quantity,
      riskLevel: raw.risk_level,
      generatedAt: new Date(raw.generated_at),
    };
  }

  private toFlaskSupplierAlert(dto: SupplierAlertItemDto) {
    return {
      supplier_id: dto.supplierId,
      supplier_name: dto.supplierName,
      category: dto.category,
      current_stock: dto.currentStock,
      min_stock: dto.minStock,
      supplier_reliability: dto.supplierReliability,
      lead_time_days: dto.leadTimeDays,
      days_since_last_order: dto.daysSinceLastOrder,
      on_time_delivery_rate: dto.onTimeDeliveryRate,
    };
  }

  private fromFlaskSupplierAlert(raw: any): SupplierAlertResponseItemDto {
    return {
      supplierId: raw.supplier_id,
      supplierName: raw.supplier_name,
      riskScore: raw.risk_score,
      riskLevel: raw.risk_level,
      alertType: raw.alert_type,
      recommendedAction: raw.recommended_action,
      estimatedDaysToStockout: raw.estimated_days_to_stockout ?? undefined,
      generatedAt: new Date(raw.generated_at),
    };
  }

  async predictStock(
    dto: StockPredictionRequestDto
  ): Promise<BatchStockPredictionResponseDto> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/predict/batch`,
          { predictions: dto.predictions.map((p) => this.toFlaskPrediction(p)) },
          { headers: this.getHeaders(), timeout: 10000 }
        )
      );
      const data = (response as any).data;
      return {
        predictions: (data.predictions || []).map((p: any) =>
          this.fromFlaskPrediction(p)
        ),
        totalProducts: data.total_products ?? (data.predictions || []).length,
        highRiskCount: data.high_risk_count ?? 0,
        criticalRiskCount: data.critical_risk_count ?? 0,
      };
    } catch (error) {
      return this.handleError(error, "Stock prediction failed");
    }
  }

  async predictSingleStock(
    dto: StockPredictionItemDto
  ): Promise<StockPredictionResponseItemDto> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/predict`,
          this.toFlaskPrediction(dto),
          { headers: this.getHeaders(), timeout: 10000 }
        )
      );
      return this.fromFlaskPrediction((response as any).data);
    } catch (error) {
      return this.handleError(error, "Single stock prediction failed");
    }
  }

  async getSupplierAlerts(
    dto: SupplierAlertRequestDto
  ): Promise<BatchSupplierAlertResponseDto> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/supplier-alerts/batch`,
          { alerts: dto.alerts.map((a) => this.toFlaskSupplierAlert(a)) },
          { headers: this.getHeaders(), timeout: 10000 }
        )
      );
      const data = (response as any).data;
      return {
        alerts: (data.alerts || []).map((a: any) =>
          this.fromFlaskSupplierAlert(a)
        ),
        totalSuppliers: data.total_suppliers ?? (data.alerts || []).length,
        highRiskCount: data.high_risk_count ?? 0,
        criticalRiskCount: data.critical_risk_count ?? 0,
      };
    } catch (error) {
      return this.handleError(error, "Supplier alerts failed");
    }
  }

  async getSingleSupplierAlert(
    dto: SupplierAlertItemDto
  ): Promise<SupplierAlertResponseItemDto> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/supplier-alerts`,
          this.toFlaskSupplierAlert(dto),
          { headers: this.getHeaders(), timeout: 10000 }
        )
      );
      return this.fromFlaskSupplierAlert((response as any).data);
    } catch (error) {
      return this.handleError(error, "Single supplier alert failed");
    }
  }

  async getProducts(): Promise<ProductsResponseDto> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.mlServiceUrl}/api/v1/ml/products`, {
          headers: this.getHeaders(),
          timeout: 5000,
        })
      );
      return (response as any).data;
    } catch (error) {
      return this.handleError(error, "Get products failed");
    }
  }

  async trainModels(nSamples: number = 2000): Promise<{ status: string; metrics: any }> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.mlServiceUrl}/api/v1/ml/train`,
          { n_samples: nSamples, retrain: true },
          { headers: this.getHeaders(), timeout: 120000 }
        )
      );
      return (response as any).data;
    } catch (error) {
      return this.handleError(error, "Model training failed");
    }
  }

  /**
   * Endpoint siap-pakai untuk dashboard Owner.
   * Menarik seluruh bahan baku (ingredient) dari DB bisnis user, mengirimnya
   * ke Flask ML service, lalu mengembalikan prediksi kebutuhan stok + alert
   * pemasok dalam bentuk yang ramah frontend.
   */
  async getOwnerStockPredictions(
    userId: string,
    horizonDays: number = 30
  ): Promise<{
    predictions: OwnerPredictionRow[];
    supplier_alerts: OwnerSupplierAlertRow[];
    total_products: number;
    high_risk_count: number;
    critical_risk_count: number;
    generated_at: string;
    horizon_days: number;
  }> {
    const businessId = await this.businessService.getBusinessForUser(userId);

    const ingredients = await this.prisma.ingredient.findMany({
      where: { businessId },
      include: { preferredSupplier: true },
    });

    if (ingredients.length === 0) {
      return {
        predictions: [],
        supplier_alerts: [],
        total_products: 0,
        high_risk_count: 0,
        critical_risk_count: 0,
        generated_at: new Date().toISOString(),
        horizon_days: horizonDays,
      };
    }

    // Model Flask dilatih dengan kategori: minuman/makanan/snack/paket.
    // Kategori bahan baku dipetakan ke "makanan" agar tidak jadi unseen (-1).
    const knownCategories = new Set(["minuman", "makanan", "snack", "paket"]);
    const mapCategory = (raw?: string | null) => {
      const cat = (raw || "").toLowerCase().trim().replace(/\s+/g, "_");
      return knownCategories.has(cat) ? cat : "makanan";
    };

    const items: StockPredictionItemDto[] = ingredients.map((ing, idx) => ({
      productId: ing.id,
      category: mapCategory(ing.category),
      currentStock: Math.max(0, Math.round(Number(ing.stock))),
      minStock: Math.max(0, Math.round(Number(ing.minStock))),
      supplierId: ing.preferredSupplierId || `SUP-UNKNOWN-${idx}`,
      supplierReliability: 0.9,
      leadTimeDays: 3,
      daysSinceLastOrder: 5,
      predictionHorizonDays: horizonDays,
    }));

    const toInt = (v: any, d = 0) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.round(n) : d;
    };

    let flaskItems: StockPredictionResponseItemDto[] = [];
    try {
      const batch = await this.predictStock({ predictions: items });
      flaskItems = batch.predictions || [];
    } catch (e) {
      this.logger.warn(`Owner prediction fallback to local heuristic: ${(e as Error).message}`);
    }

    const byId = new Map(ingredients.map((i) => [i.id, i]));

    // Model Flask dibatasi maksimal 30 hari; untuk horizon lebih panjang
    // prediksi diskalakan proporsional.
    const flaskHorizon = Math.min(30, Math.max(1, horizonDays));
    const horizonScale = horizonDays / flaskHorizon;

    const predictions: OwnerPredictionRow[] = items.map((item, idx) => {
      const ing = byId.get(item.productId)!;
      const ml = flaskItems.find((f) => f.productId === item.productId);
      const currentStock = item.currentStock;
      const avgDaily = Math.max(1, item.minStock || 5);
      const fallbackDemand = Math.round(avgDaily * horizonDays);
      const totalPredicted = ml
        ? Math.round(toInt(ml.predictedDemand) * horizonScale)
        : fallbackDemand;
      const recommendedPo = ml
        ? Math.max(
            0,
            Math.round(toInt(ml.recommendedOrderQuantity) * horizonScale)
          )
        : Math.max(0, Math.round(totalPredicted * 1.2 - currentStock));
      const daysToStockout =
        totalPredicted > 0
          ? Math.round((currentStock / (totalPredicted / horizonDays)) * 10) / 10
          : 999;

      let riskLevel = ml?.riskLevel || "low";
      if (!ml) {
        if (currentStock <= item.minStock) riskLevel = "critical";
        else if (daysToStockout <= 7) riskLevel = "high";
        else if (daysToStockout <= 14) riskLevel = "medium";
      }

      return {
        product_id: item.productId,
        product_name: ing.name,
        category: ing.category || "bahan_baku",
        unit: ing.unit,
        current_stock: currentStock,
        min_stock: item.minStock,
        total_predicted: totalPredicted,
        prediction_horizon_days: horizonDays,
        recommended_reorder_point: ml ? toInt(ml.recommendedReorderPoint) : item.minStock,
        recommended_po_qty: recommendedPo,
        confidence: ml ? Number(ml.confidenceScore) || 0.7 : 0.6,
        risk_level: riskLevel,
      };
    });

    const supplierAlerts = await this.buildOwnerSupplierAlerts(ingredients);

    return {
      predictions: predictions.sort((a, b) => {
        const rank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
        const diff = (rank[a.risk_level] ?? 4) - (rank[b.risk_level] ?? 4);
        return diff !== 0 ? diff : b.recommended_po_qty - a.recommended_po_qty;
      }),
      supplier_alerts: supplierAlerts,
      total_products: predictions.length,
      high_risk_count: predictions.filter((p) => p.risk_level === "high").length,
      critical_risk_count: predictions.filter((p) => p.risk_level === "critical").length,
      generated_at: new Date().toISOString(),
      horizon_days: horizonDays,
    };
  }

  private async buildOwnerSupplierAlerts(
    ingredients: Array<any>
  ): Promise<OwnerSupplierAlertRow[]> {
    const grouped = new Map<string, { name: string; category: string; items: string[]; minRatio: number }>();

    for (const ing of ingredients) {
      if (!ing.preferredSupplier) continue;
      const sup = ing.preferredSupplier;
      const entry: { name: string; category: string; items: string[]; minRatio: number } =
        grouped.get(sup.id) || {
          name: sup.name,
          category: sup.category || "umum",
          items: [] as string[],
          minRatio: 1,
        };
      const minStock = Number(ing.minStock) || 0;
      const stock = Number(ing.stock) || 0;
      const ratio = minStock > 0 ? stock / minStock : 1;
      if (ratio <= 1.5) {
        entry.items.push(`${ing.name} (stok ${Math.round(stock)} ${ing.unit})`);
        entry.minRatio = Math.min(entry.minRatio, ratio);
      }
      grouped.set(sup.id, entry);
    }

    const rows: OwnerSupplierAlertRow[] = [];
    for (const [supplierId, entry] of grouped.entries()) {
      if (entry.items.length === 0) continue;
      const riskLevel = entry.minRatio <= 0.5 ? "critical" : entry.minRatio <= 1 ? "high" : "medium";
      rows.push({
        supplier_id: supplierId,
        supplier_name: entry.name,
        category: entry.category,
        risk_score: Math.round((1 - Math.min(1, entry.minRatio)) * 100) / 100,
        risk_level: riskLevel,
        alert_type: "stockout_risk",
        recommended_action:
          riskLevel === "critical"
            ? "Segera buat PO, stok bahan di bawah batas minimum."
            : "Rencanakan PO dalam waktu dekat.",
      });
    }
    return rows.sort((a, b) => (a.risk_level === "critical" ? -1 : 1));
  }

  // Helper method to convert internal product data to ML prediction format
  mapProductToPredictionDto(product: {
    id: string;
    category: string;
    stock: number;
    minStock: number;
    supplierId: string;
    supplierReliability: number;
    leadTimeDays: number;
    daysSinceLastOrder: number;
  }): StockPredictionItemDto {
    return {
      productId: product.id,
      category: product.category,
      currentStock: product.stock,
      minStock: product.minStock,
      supplierId: product.supplierId,
      supplierReliability: product.supplierReliability,
      leadTimeDays: product.leadTimeDays,
      daysSinceLastOrder: product.daysSinceLastOrder,
      predictionHorizonDays: 7,
    };
  }

  // Helper method to convert internal supplier data to ML alert format
  mapSupplierToAlertDto(supplier: {
    id: string;
    name: string;
    category: string;
    currentStock: number;
    minStock: number;
    reliability: number;
    leadTimeDays: number;
    daysSinceLastOrder: number;
    onTimeDeliveryRate: number;
  }): SupplierAlertItemDto {
    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      category: supplier.category,
      currentStock: supplier.currentStock,
      minStock: supplier.minStock,
      supplierReliability: supplier.reliability,
      leadTimeDays: supplier.leadTimeDays,
      daysSinceLastOrder: supplier.daysSinceLastOrder,
      onTimeDeliveryRate: supplier.onTimeDeliveryRate,
    };
  }
}