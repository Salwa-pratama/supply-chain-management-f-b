import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { CreateSupplierItemDto, UpdateSupplierItemDto } from "./dto/create-supplier-item.dto";

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ambil supplier profile untuk user pemasok yang sedang login
   */
  async getMySupplierProfile(userId: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { userId },
      include: {
        supplierItems: true,
        businessSuppliers: {
          include: { business: true },
        },
      },
    });

    if (!supplier) {
      throw new NotFoundException("Profil pemasok tidak ditemukan untuk akun ini.");
    }

    return supplier;
  }

  async updateMyProfile(
    userId: string,
    dto: { name?: string; phone?: string; address?: string; category?: string }
  ) {
    const supplier = await this.getMySupplierProfile(userId);

    return this.prisma.supplier.update({
      where: { id: supplier.id },
      data: {
        name: dto.name ?? supplier.name,
        phone: dto.phone ?? supplier.phone,
        address: dto.address ?? supplier.address,
        category: dto.category ?? supplier.category,
      },
    });
  }

  /**
   * Ambil seluruh mitra pemasok (untuk pemilik bisnis/gudang)
   */
  async findAll() {
    return this.prisma.supplier.findMany({
      where: { isActive: true },
      include: {
        supplierItems: {
          where: { isAvailable: true },
        },
      },
      orderBy: { name: "asc" },
    });
  }

  async findOne(id: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      include: {
        supplierItems: true,
      },
    });

    if (!supplier) {
      throw new NotFoundException(`Pemasok ${id} tidak ditemukan.`);
    }

    return supplier;
  }

  async addSupplierItem(dto: CreateSupplierItemDto, userId: string) {
    const supplier = await this.getMySupplierProfile(userId);
    const stockQty = dto.stockQty ?? dto.stock ?? 0;

    return this.prisma.supplierItem.create({
      data: {
        supplierId: supplier.id,
        name: dto.name.trim(),
        unit: dto.unit.trim(),
        price: dto.price,
        stockQty,
        isAvailable: dto.isAvailable ?? stockQty > 0,
      },
    });
  }

  async updateSupplierItem(itemId: string, dto: UpdateSupplierItemDto, userId: string) {
    const supplier = await this.getMySupplierProfile(userId);

    const existing = await this.prisma.supplierItem.findFirst({
      where: { id: itemId, supplierId: supplier.id },
    });

    if (!existing) {
      throw new NotFoundException("Item katalog tidak ditemukan pada pemasok ini.");
    }

    const nextStock =
      dto.stockQty !== undefined
        ? dto.stockQty
        : dto.stock !== undefined
          ? dto.stock
          : Number(existing.stockQty ?? 0);

    return this.prisma.supplierItem.update({
      where: { id: existing.id },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : existing.name,
        unit: dto.unit !== undefined ? dto.unit.trim() : existing.unit,
        price: dto.price !== undefined ? dto.price : existing.price,
        stockQty: nextStock,
        isAvailable: dto.isAvailable !== undefined ? dto.isAvailable : existing.isAvailable,
      },
    });
  }

  async deleteSupplierItem(itemId: string, userId: string) {
    const supplier = await this.getMySupplierProfile(userId);

    const existing = await this.prisma.supplierItem.findFirst({
      where: { id: itemId, supplierId: supplier.id },
      include: { _count: { select: { purchaseOrderItems: true } } },
    });

    if (!existing) {
      throw new NotFoundException("Item katalog tidak ditemukan pada pemasok ini.");
    }

    if (existing._count.purchaseOrderItems > 0) {
      return this.prisma.supplierItem.update({
        where: { id: existing.id },
        data: { isAvailable: false },
      });
    }

    return this.prisma.supplierItem.delete({
      where: { id: existing.id },
    });
  }

  async getMyCatalog(userId: string) {
    const supplier = await this.getMySupplierProfile(userId);
    return this.prisma.supplierItem.findMany({
      where: { supplierId: supplier.id },
      orderBy: { name: "asc" },
    });
  }
}
