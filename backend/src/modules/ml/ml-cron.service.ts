import {
  Injectable,
  Logger,
} from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../../database/prisma.service";
import { MlService } from "./ml.service";
import { BusinessService } from "../business/business.service";

@Injectable()
export class MlCronService {
  private readonly logger = new Logger(MlCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mlService: MlService,
    private readonly businessService: BusinessService
  ) {}

  /**
   * Daily cron job at 2 AM to generate stock predictions and supplier alerts
   * Runs for all active businesses
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateDailyPredictionsAndAlerts() {
    this.logger.log("Starting daily ML predictions and alerts generation...");

    try {
      // Get all active businesses
      const businesses = await this.prisma.business.findMany({
        where: { },
        select: { id: true },
      });

      this.logger.log(`Found ${businesses.length} businesses to process`);

      for (const business of businesses) {
        try {
          await this.processBusiness(business.id);
        } catch (error) {
          const err = error as Error;
          this.logger.error(`Failed to process business ${business.id}: ${err.message}`);
        }
      }

      this.logger.log("Daily ML predictions and alerts generation completed");
    } catch (error) {
      const err = error as Error;
      this.logger.error(`Daily cron job failed: ${err.message}`);
    }
  }

  private async processBusiness(businessId: string) {
    // Get products with low stock for this business
    const products = await this.prisma.product.findMany({
      where: {
        businessId,
        isAvailable: true,
      },
      include: {
        productIngredients: {
          include: { ingredient: true },
        },
      },
    });

    // Get suppliers for this business
    const businessSuppliers = await this.prisma.businessSupplier.findMany({
      where: {
        businessId,
        status: "active",
      },
      include: {
        supplier: {
          include: {
            supplierItems: true,
          },
        },
      },
    });

    if (products.length === 0 && businessSuppliers.length === 0) {
      return;
    }

    // Prepare stock prediction requests
    const stockPredictionRequests = products
      .filter((p) => p.productIngredients.length > 0)
      .map((product) => {
        // Find the main ingredient for this product
        const mainIngredient = product.productIngredients[0]?.ingredient;
        // Use the first supplier that has items, or default
        const supplier = businessSuppliers.find((bs) => bs.supplier.supplierItems.length > 0)?.supplier;

        return {
          productId: product.id,
          category: product.category || "unknown",
          currentStock: mainIngredient ? Number(mainIngredient.stock) : 0,
          minStock: mainIngredient ? Number(mainIngredient.minStock) : 0,
          supplierId: supplier?.id || "unknown",
          supplierReliability: supplier?.reliability || 0.9,
          leadTimeDays: supplier?.leadTimeDays || 3,
          daysSinceLastOrder: 7, // Default, could be calculated from purchase orders
          predictionHorizonDays: 7,
        };
      });

    // Prepare supplier alert requests
    const supplierAlertRequests = await Promise.all(
      businessSuppliers.map(async (bs) => {
        const supplier = bs.supplier;
        // Get average stock for this supplier's items
        const supplierItems = supplier.supplierItems.filter(
          (si) => si.isAvailable
        );

        const avgStock = supplierItems.length > 0
          ? supplierItems.reduce((sum, item) => sum + Number(item.stockQty || 0), 0) / supplierItems.length
          : 0;

        const minStock = supplierItems.length > 0
          ? Math.min(...supplierItems.map((item) => Number(item.stockQty || 0)))
          : 0;

        return {
          supplierId: supplier.id,
          supplierName: supplier.name,
          category: supplier.category || "unknown",
          currentStock: Math.floor(avgStock),
          minStock,
          supplierReliability: supplier.reliability,
          leadTimeDays: supplier.leadTimeDays,
          daysSinceLastOrder: 7, // Default
          onTimeDeliveryRate: supplier.reliability, // Use reliability as proxy
        };
      })
    );

    // Call ML service for predictions
    try {
      if (stockPredictionRequests.length > 0) {
        const predictions = await this.mlService.predictStock({
          predictions: stockPredictionRequests,
        });
        this.logger.log(`Generated ${predictions.predictions.length} stock predictions for business ${businessId}`);
        
        // Log high/critical risk products
        const highRisk = predictions.predictions.filter((p) => p.riskLevel === "high" || p.riskLevel === "critical");
        if (highRisk.length > 0) {
          this.logger.warn(`Business ${businessId} has ${highRisk.length} high/critical risk products`);
        }
      }

      if (supplierAlertRequests.length > 0) {
        const alerts = await this.mlService.getSupplierAlerts({
          alerts: supplierAlertRequests,
        });
        this.logger.log(`Generated ${alerts.alerts.length} supplier alerts for business ${businessId}`);
        
        // Log high/critical risk suppliers
        const highRisk = alerts.alerts.filter((a) => a.riskLevel === "high" || a.riskLevel === "critical");
        if (highRisk.length > 0) {
          this.logger.warn(`Business ${businessId} has ${highRisk.length} high/critical risk suppliers`);
        }
      }
    } catch (error) {
      const err = error as Error;
      this.logger.error(`ML service call failed for business ${businessId}: ${err.message}`);
      throw err;
    }
  }

  /**
   * Manual trigger for testing
   */
  async triggerManualRun(businessId?: string) {
    if (businessId) {
      await this.processBusiness(businessId);
    } else {
      await this.generateDailyPredictionsAndAlerts();
    }
  }
}