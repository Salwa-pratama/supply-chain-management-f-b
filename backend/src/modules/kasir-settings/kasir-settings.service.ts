import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { BusinessService } from "../business/business.service";
import { UpdateKasirSettingsDto } from "./dto/update-kasir-settings.dto";

@Injectable()
export class KasirSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly businessService: BusinessService
  ) {}

  /**
   * Mendapatkan pengaturan kasir untuk business (dan branch jika ada)
   * Jika branchId tidak diberikan, ambil pengaturan level business
   */
  async getSettings(userId: string, branchId?: string) {
    const businessId = await this.businessService.getBusinessForUser(userId);

    let settings = await this.prisma.kasirSettings.findFirst({
      where: {
        businessId,
        branchId: branchId ?? null,
      },
    });

    // Jika tidak ada settings di level branch, fallback ke level business
    if (!settings && branchId) {
      settings = await this.prisma.kasirSettings.findFirst({
        where: {
          businessId,
          branchId: null,
        },
      });
    }

    // Jika masih tidak ada, buat default
    if (!settings) {
      settings = await this.prisma.kasirSettings.create({
        data: {
          businessId,
          branchId: branchId ?? null,
        },
      });
    }

    return settings;
  }

  /**
   * Update pengaturan kasir
   */
  async updateSettings(userId: string, dto: UpdateKasirSettingsDto, branchId?: string) {
    const businessId = await this.businessService.getBusinessForUser(userId);

    // Validasi branch jika diberikan
    if (branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: branchId, businessId, isActive: true },
      });
      if (!branch) {
        throw new NotFoundException("Cabang tidak ditemukan di bisnis Anda.");
      }
    }

    // Cek apakah settings sudah ada
    const existing = await this.prisma.kasirSettings.findFirst({
      where: {
        businessId,
        branchId: branchId ?? null,
      },
    });

    let settings;
    if (existing) {
      // Update existing
      settings = await this.prisma.kasirSettings.update({
        where: { id: existing.id },
        data: this.mapDtoToData(dto),
      });
    } else {
      // Create new
      settings = await this.prisma.kasirSettings.create({
        data: {
          businessId,
          branchId: branchId ?? null,
          ...this.mapDtoToData(dto),
        },
      });
    }

    return settings;
  }

  /**
   * Mendapatkan semua settings untuk business (level business + semua branch)
   */
  async getAllSettings(userId: string) {
    const businessId = await this.businessService.getBusinessForUser(userId);

    const settings = await this.prisma.kasirSettings.findMany({
      where: { businessId },
      include: {
        branch: {
          select: { id: true, name: true, code: true, isMain: true },
        },
      },
      orderBy: [{ branchId: "asc" }],
    });

    return settings;
  }

  private mapDtoToData(dto: UpdateKasirSettingsDto) {
    const data: Record<string, unknown> = {};

    if (dto.receiptHeader !== undefined) data.receiptHeader = dto.receiptHeader;
    if (dto.receiptFooter !== undefined) data.receiptFooter = dto.receiptFooter;
    if (dto.autoPrintReceipt !== undefined) data.autoPrintReceipt = dto.autoPrintReceipt;
    if (dto.printerName !== undefined) data.printerName = dto.printerName;
    if (dto.enableCash !== undefined) data.enableCash = dto.enableCash;
    if (dto.enableQris !== undefined) data.enableQris = dto.enableQris;
    if (dto.enableEdc !== undefined) data.enableEdc = dto.enableEdc;
    if (dto.qrisMerchantId !== undefined) data.qrisMerchantId = dto.qrisMerchantId;
    if (dto.edcMerchantId !== undefined) data.edcMerchantId = dto.edcMerchantId;
    if (dto.currency !== undefined) data.currency = dto.currency;
    if (dto.locale !== undefined) data.locale = dto.locale;
    if (dto.timezone !== undefined) data.timezone = dto.timezone;
    if (dto.defaultOrderType !== undefined) data.defaultOrderType = dto.defaultOrderType;
    if (dto.requireCustomer !== undefined) data.requireCustomer = dto.requireCustomer;
    if (dto.autoAssignTable !== undefined) data.autoAssignTable = dto.autoAssignTable;

    return data;
  }
}