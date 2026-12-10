import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { BusinessService } from "../business/business.service";
import { CreatePurchaseOrderDto, QcReceiveDto, UpdatePoStatusDto } from "./dto/create-po.dto";

const PO_INCLUDE = {
  business: true,
  supplier: true,
  purchaseOrderItems: {
    include: { supplierItem: true, ingredient: true },
  },
  createdBy: { select: { id: true, name: true, role: true } },
};

const SUPPLIER_ALLOWED_TRANSITIONS: Record<string, string[]> = {
  draft: ["confirmed", "cancelled"],
  sent: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["cancelled"],
  received: [],
  cancelled: [],
};

function normalizeMaterialName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "")
    .trim()
    .toLowerCase();
}

function convertSupplyUnit(qty: number, fromUnit?: string | null, toUnit?: string | null): number {
  const from = (fromUnit || "").trim().toLowerCase();
  const to = (toUnit || "").trim().toLowerCase();
  if (!from || !to || from === to) return qty;

  if (from === "kg" && (to === "gram" || to === "gr" || to === "g")) return qty * 1000;
  if ((from === "gram" || from === "gr" || from === "g") && to === "kg") return qty / 1000;
  if ((from === "liter" || from === "l") && to === "ml") return qty * 1000;
  if (from === "ml" && (to === "liter" || to === "l")) return qty / 1000;

  return qty;
}

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly businessService: BusinessService
  ) {}

  async findAll(userId: string, role: string) {
    if (role === "pemasok") {
      const supplier = await this.prisma.supplier.findUnique({
        where: { userId },
      });

      if (!supplier) {
        throw new NotFoundException("Profil pemasok tidak ditemukan.");
      }

      return this.prisma.purchaseOrder.findMany({
        where: { supplierId: supplier.id },
        include: PO_INCLUDE,
        orderBy: { createdAt: "desc" },
      });
    }

    const businessId = await this.businessService.getBusinessForUser(userId);

    return this.prisma.purchaseOrder.findMany({
      where: { businessId },
      include: PO_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string, userId?: string, role?: string) {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: PO_INCLUDE,
    });

    if (!po) {
      throw new NotFoundException(`PO ${id} tidak ditemukan.`);
    }

    if (userId && role) {
      if (role === "pemasok") {
        if (po.supplier?.userId !== userId) {
          throw new ForbiddenException("Anda tidak memiliki akses ke Purchase Order ini.");
        }
      } else if (role !== "super_admin") {
        const businessId = await this.businessService.getBusinessForUser(userId);
        if (po.businessId !== businessId) {
          throw new ForbiddenException("Purchase Order ini bukan milik bisnis Anda.");
        }
      }
    }

    return po;
  }

  async create(dto: CreatePurchaseOrderDto, userId: string) {
    const businessId = await this.businessService.getBusinessForUser(userId);

    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException("Minimal harus ada 1 item komoditas dalam Purchase Order.");
    }

    const supplier = await this.prisma.supplier.findUnique({
      where: { id: dto.supplierId },
    });

    if (!supplier || !supplier.isActive) {
      throw new NotFoundException("Mitra pemasok tidak ditemukan atau tidak aktif.");
    }

    return this.prisma.$transaction(async (tx) => {
      // Pastikan relasi mitra bisnis-pemasok tercatat aktif
      await tx.businessSupplier.upsert({
        where: {
          businessId_supplierId: {
            businessId,
            supplierId: supplier.id,
          },
        },
        update: { status: "active" },
        create: {
          businessId,
          supplierId: supplier.id,
          status: "active",
        },
      });

      const businessIngredients = await tx.ingredient.findMany({
        where: { businessId },
        select: { id: true, name: true },
      });

      const resolvedItems: {
        supplierItemId?: string;
        ingredientId?: string;
        quantity: number;
        price: number;
      }[] = [];

      for (const item of dto.items) {
        let resolvedSupplierItemId = item.supplierItemId;
        let resolvedIngredientId = item.ingredientId;
        let resolvedPrice = Number(item.price);

        if (resolvedSupplierItemId) {
          const supItem = await tx.supplierItem.findFirst({
            where: { id: resolvedSupplierItemId, supplierId: supplier.id },
          });

          if (!supItem) {
            throw new NotFoundException("Item katalog pemasok tidak ditemukan.");
          }
          if (!supItem.isAvailable) {
            throw new BadRequestException(`Item "${supItem.name}" sedang dinonaktifkan oleh pemasok.`);
          }
          if (supItem.stockQty !== null && Number(supItem.stockQty) < item.quantity) {
            throw new BadRequestException(
              `Stok katalog pemasok untuk "${supItem.name}" tidak mencukupi (tersedia ${Number(supItem.stockQty)} ${supItem.unit}, diminta ${item.quantity} ${supItem.unit}).`
            );
          }

          if (!resolvedPrice || resolvedPrice <= 0) {
            resolvedPrice = Number(supItem.price);
          }

          // Cocokkan bahan baku gudang secara otomatis jika belum dipilih manual
          if (!resolvedIngredientId) {
            const supNorm = normalizeMaterialName(supItem.name);
            const matched = businessIngredients.find((ing) => {
              const ingNorm = normalizeMaterialName(ing.name);
              return ingNorm.includes(supNorm) || supNorm.includes(ingNorm);
            });
            if (matched) {
              resolvedIngredientId = matched.id;
            }
          }
        }

        if (resolvedIngredientId) {
          const existsIng = businessIngredients.some((i) => i.id === resolvedIngredientId);
          if (!existsIng) {
            throw new NotFoundException("Bahan baku tujuan di gudang tidak ditemukan.");
          }
        }

        resolvedItems.push({
          supplierItemId: resolvedSupplierItemId,
          ingredientId: resolvedIngredientId,
          quantity: Number(item.quantity),
          price: resolvedPrice,
        });
      }

      const computedTotal = resolvedItems.reduce(
        (sum, it) => sum + it.quantity * it.price,
        0
      );

      return tx.purchaseOrder.create({
        data: {
          businessId,
          supplierId: supplier.id,
          createdById: userId,
          status: "sent",
          totalAmount: dto.totalAmount > 0 ? dto.totalAmount : computedTotal,
          purchaseOrderItems: {
            create: resolvedItems,
          },
        },
        include: PO_INCLUDE,
      });
    });
  }

  /**
   * Pemasok mengonfirmasi, mengirim, atau membatalkan PO.
   * Saat status berubah ke 'confirmed', stok katalog pemasok otomatis dialokasikan (dikurangi).
   */
  async updateStatusBySupplier(
    id: string,
    dto: UpdatePoStatusDto,
    userId?: string,
    role?: string
  ) {
    const po = await this.findOne(id, userId, role);

    if (po.status === dto.status) {
      return po;
    }

    const allowed = SUPPLIER_ALLOWED_TRANSITIONS[po.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Status PO tidak dapat diubah dari "${po.status}" ke "${dto.status}".`
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Alokasi stok katalog pemasok saat PO dikonfirmasi
      if (dto.status === "confirmed" && (po.status === "sent" || po.status === "draft")) {
        for (const item of po.purchaseOrderItems) {
          if (!item.supplierItemId) continue;

          const supItem = await tx.supplierItem.findUnique({
            where: { id: item.supplierItemId },
          });
          if (!supItem) continue;

          const qty = Number(item.quantity);
          const currentStock = Number(supItem.stockQty ?? 0);
          if (currentStock < qty) {
            throw new BadRequestException(
              `Stok katalog "${supItem.name}" tidak cukup untuk dialokasikan (tersedia ${currentStock} ${supItem.unit}, dibutuhkan ${qty} ${supItem.unit}).`
            );
          }

          await tx.supplierItem.update({
            where: { id: supItem.id },
            data: {
              stockQty: { decrement: qty },
            },
          });
        }
      }

      // Kembalikan stok katalog pemasok jika PO dibatalkan setelah sebelumnya dikonfirmasi
      if (dto.status === "cancelled" && po.status === "confirmed") {
        for (const item of po.purchaseOrderItems) {
          if (!item.supplierItemId) continue;
          await tx.supplierItem.update({
            where: { id: item.supplierItemId },
            data: {
              stockQty: { increment: Number(item.quantity) },
            },
          });
        }
      }

      return tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: dto.status,
          deliveryNote: dto.deliveryNote || po.deliveryNote,
          driverInfo: dto.driverInfo || po.driverInfo,
        },
        include: PO_INCLUDE,
      });
    });
  }

  /**
   * Pembatalan PO oleh Pemilik / Gudang sebelum barang dikirim/diterima
   */
  async cancelByBuyer(id: string, userId: string) {
    const businessId = await this.businessService.getBusinessForUser(userId);
    const po = await this.findOne(id);

    if (po.businessId !== businessId) {
      throw new ForbiddenException("Purchase Order ini bukan milik bisnis Anda.");
    }

    if (po.status === "shipped" || po.status === "received") {
      throw new BadRequestException("PO yang sudah dikirim atau diterima tidak dapat dibatalkan.");
    }

    if (po.status === "cancelled") {
      return po;
    }

    return this.prisma.$transaction(async (tx) => {
      if (po.status === "confirmed") {
        for (const item of po.purchaseOrderItems) {
          if (!item.supplierItemId) continue;
          await tx.supplierItem.update({
            where: { id: item.supplierItemId },
            data: {
              stockQty: { increment: Number(item.quantity) },
            },
          });
        }
      }

      return tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: "cancelled" },
        include: PO_INCLUDE,
      });
    });
  }

  /**
   * Gudang / Pemilik memverifikasi QC dan menerima barang
   * SCM Automation: Tambahkan stok bahan baku di gudang secara otomatis!
   */
  async verifyQcAndReceive(id: string, dto: QcReceiveDto, userId: string) {
    const businessId = await this.businessService.getBusinessForUser(userId);
    const po = await this.findOne(id);

    if (po.businessId !== businessId) {
      throw new ForbiddenException("Purchase Order ini bukan milik bisnis Anda.");
    }

    if (po.status === "received") {
      throw new BadRequestException("PO ini sudah pernah diterima dan diverifikasi sebelumnya.");
    }

    if (po.status === "cancelled") {
      throw new BadRequestException("PO yang sudah dibatalkan tidak dapat diterima QC.");
    }

    return this.prisma.$transaction(async (tx) => {
      const updatedPo = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: "received",
          qcStatus: dto.qcStatus || "passed",
          qcNotes: dto.qcNotes || "QC Lolos",
          receivedAt: new Date(),
        },
        include: PO_INCLUDE,
      });

      if (dto.qcStatus === "passed" || dto.qcStatus === "partial") {
        for (const item of po.purchaseOrderItems) {
          let targetIngredientId = item.ingredientId;
          let targetIngredientUnit = item.ingredient?.unit || item.supplierItem?.unit;

          // Jika PO dipesan dari item baru di katalog pemasok tanpa ingredientId, buat/cocokkan bahan baku di gudang owner
          if (!targetIngredientId && item.supplierItem) {
            const cleanName = item.supplierItem.name.replace(/\([^)]*\)/g, "").trim();
            const existingIng = await tx.ingredient.findFirst({
              where: {
                businessId,
                name: { contains: cleanName },
              },
            });

            if (existingIng) {
              targetIngredientId = existingIng.id;
              targetIngredientUnit = existingIng.unit;
            } else {
              const newIng = await tx.ingredient.create({
                data: {
                  businessId,
                  preferredSupplierId: po.supplierId,
                  name: cleanName || item.supplierItem.name,
                  unit: item.supplierItem.unit,
                  stock: 0,
                  minStock: 10,
                  category: "bahan_baku",
                },
              });
              targetIngredientId = newIng.id;
              targetIngredientUnit = newIng.unit;
            }

            await tx.purchaseOrderItem.update({
              where: { id: item.id },
              data: { ingredientId: targetIngredientId },
            });
          }

          if (targetIngredientId) {
            const restockQty = convertSupplyUnit(
              Number(item.quantity),
              item.supplierItem?.unit,
              targetIngredientUnit
            );

            await tx.ingredient.update({
              where: { id: targetIngredientId },
              data: {
                stock: {
                  increment: restockQty,
                },
              },
            });

            await tx.stockMovement.create({
              data: {
                ingredientId: targetIngredientId,
                createdById: userId,
                type: "in",
                qty: restockQty,
                referenceId: `PO_RECEIVE: ${po.id.slice(0, 8)} (${po.deliveryNote || "SJ"})`,
              },
            });
          }
        }
      }

      return (
        (await tx.purchaseOrder.findUnique({
          where: { id: updatedPo.id },
          include: PO_INCLUDE,
        })) ?? updatedPo
      );
    });
  }
}
