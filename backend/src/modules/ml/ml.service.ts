import {
  HttpException,
  HttpStatus,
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
import { ProductsResponseDto } from "./dto/product.dto";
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
  preferred_supplier_id?: string | null;
  preferred_supplier_name?: string | null;
  avg_daily_usage?: number;
  days_to_stockout?: number;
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

    // Ambil histori pemakaian stok 30 hari terakhir & histori PO pemasok nyata
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const ingredientIds = ingredients.map((i) => i.id);
    const [outMovements, recentPos] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where: {
          ingredientId: { in: ingredientIds },
          type: "out",
          createdAt: { gte: thirtyDaysAgo },
        },
        select: { ingredientId: true, qty: true, createdAt: true },
      }),
      this.prisma.purchaseOrder.findMany({
        where: { businessId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          supplierId: true,
          status: true,
          createdAt: true,
          receivedAt: true,
        },
      }),
    ]);

    const usageStats = new Map<string, { totalOut: number; earliestAt: number }>();
    for (const mv of outMovements) {
      const prev = usageStats.get(mv.ingredientId) || {
        totalOut: 0,
        earliestAt: mv.createdAt.getTime(),
      };
      prev.totalOut += Number(mv.qty) || 0;
      prev.earliestAt = Math.min(prev.earliestAt, mv.createdAt.getTime());
      usageStats.set(mv.ingredientId, prev);
    }

    const supStats = new Map<
      string,
      { lastOrderAt: number; leadDaysSum: number; leadCount: number; okCount: number; doneCount: number }
    >();
    for (const po of recentPos) {
      const prev = supStats.get(po.supplierId) || {
        lastOrderAt: po.createdAt.getTime(),
        leadDaysSum: 0,
        leadCount: 0,
        okCount: 0,
        doneCount: 0,
      };
      prev.lastOrderAt = Math.max(prev.lastOrderAt, po.createdAt.getTime());
      if (po.status === "received") {
        prev.okCount += 1;
        prev.doneCount += 1;
        if (po.receivedAt) {
          const lead = Math.max(1, (po.receivedAt.getTime() - po.createdAt.getTime()) / 86400000);
          prev.leadDaysSum += lead;
          prev.leadCount += 1;
        }
      } else if (po.status === "cancelled") {
        prev.doneCount += 1;
      }
      supStats.set(po.supplierId, prev);
    }

    // Model Flask dilatih dengan kategori: minuman/makanan/snack/paket.
    // Kategori bahan baku dipetakan ke "makanan" agar tidak jadi unseen (-1).
    const knownCategories = new Set(["minuman", "makanan", "snack", "paket"]);
    const mapCategory = (raw?: string | null) => {
      const cat = (raw || "").toLowerCase().trim().replace(/\s+/g, "_");
      return knownCategories.has(cat) ? cat : "makanan";
    };

    const nowMs = Date.now();
    const items: StockPredictionItemDto[] = ingredients.map((ing) => {
      const supStat = ing.preferredSupplierId ? supStats.get(ing.preferredSupplierId) : undefined;
      const daysSinceLastOrder = supStat
        ? Math.max(0, Math.round((nowMs - supStat.lastOrderAt) / 86400000))
        : 5;
      const leadTimeDays =
        supStat && supStat.leadCount > 0
          ? Math.max(1, Math.min(30, Math.round(supStat.leadDaysSum / supStat.leadCount)))
          : 3;
      const supplierReliability =
        supStat && supStat.doneCount > 0
          ? Math.max(0.5, Math.min(0.99, Math.round((supStat.okCount / supStat.doneCount) * 100) / 100))
          : 0.9;

      return {
        productId: ing.id,
        category: mapCategory(ing.category),
        currentStock: Math.max(0, Math.round(Number(ing.stock))),
        minStock: Math.max(0, Math.round(Number(ing.minStock))),
        supplierId: ing.preferredSupplierId || "SUP-DEFAULT",
        supplierReliability,
        leadTimeDays,
        daysSinceLastOrder,
        predictionHorizonDays: horizonDays,
      };
    });

    const toNum = (v: unknown, d = 0) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : d;
    };

    let flaskItems: StockPredictionResponseItemDto[] = [];
    try {
      const batch = await this.predictStock({ predictions: items });
      flaskItems = batch.predictions || [];
    } catch (e) {
      this.logger.warn(`Owner prediction fallback to local heuristic: ${(e as Error).message}`);
    }

    const byId = new Map(ingredients.map((i) => [i.id, i]));
    const flaskHorizon = Math.min(30, Math.max(1, horizonDays));

    const predictions: OwnerPredictionRow[] = items.map((item) => {
      const ing = byId.get(item.productId)!;
      const ml = flaskItems.find((f) => f.productId === item.productId);
      const currentStock = item.currentStock;

      // Hitung laju konsumsi harian aktual dari StockMovement (jika ada)
      const mvStat = usageStats.get(item.productId);
      const observedSpanDays = mvStat
        ? Math.max(1, Math.min(30, Math.ceil((nowMs - mvStat.earliestAt) / 86400000)))
        : 0;
      const actualDaily = mvStat && observedSpanDays > 0 ? mvStat.totalOut / observedSpanDays : 0;

      // Laju harian dari Flask ML (Flask mengembalikan total demand utk flaskHorizon hari)
      const mlDaily = ml ? Math.max(0, toNum(ml.predictedDemand) / flaskHorizon) : 0;

      // Gabungkan konsumsi aktual dengan faktor musiman ML agar akurat untuk berbagai satuan (gram, ml, pcs)
      let effectiveDaily: number;
      if (actualDaily > 0) {
        const seasonalMultiplier = mlDaily > 0 ? Math.min(1.4, Math.max(0.75, mlDaily / 35)) : 1.0;
        effectiveDaily = actualDaily * seasonalMultiplier;
      } else if (item.minStock >= 200) {
        effectiveDaily = Math.max(mlDaily, item.minStock * 0.15);
      } else {
        effectiveDaily = mlDaily > 0 ? mlDaily : Math.max(1, item.minStock * 0.25);
      }

      const totalPredicted = Math.max(1, Math.round(effectiveDaily * horizonDays));
      const recommendedPo = Math.max(0, Math.round(totalPredicted + item.minStock - currentStock));
      const recommendedReorderPoint = Math.max(
        item.minStock,
        Math.round(effectiveDaily * item.leadTimeDays * 1.5)
      );
      const daysToStockout =
        effectiveDaily > 0 ? Math.round((currentStock / effectiveDaily) * 10) / 10 : 999;

      let riskLevel = "low";
      if (currentStock <= 0 || currentStock <= item.minStock * 0.5 || daysToStockout <= 3) {
        riskLevel = "critical";
      } else if (currentStock <= item.minStock || daysToStockout <= 7) {
        riskLevel = "high";
      } else if (currentStock <= item.minStock * 1.5 || daysToStockout <= 14) {
        riskLevel = "medium";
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
        recommended_reorder_point: recommendedReorderPoint,
        recommended_po_qty: recommendedPo,
        confidence: ml ? toNum(ml.confidenceScore, 0.8) : 0.6,
        risk_level: riskLevel,
        preferred_supplier_id: ing.preferredSupplierId ?? null,
        preferred_supplier_name: ing.preferredSupplier?.name ?? null,
        avg_daily_usage: Math.round(effectiveDaily * 10) / 10,
        days_to_stockout: daysToStockout,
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
    const rank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    return rows.sort((a, b) => (rank[a.risk_level] ?? 4) - (rank[b.risk_level] ?? 4));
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