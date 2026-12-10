"use client";

import { useMemo, useState } from "react";
import { useSuppliers } from "@/features/suppliers/hooks/use-suppliers";
import { useInventory } from "@/features/inventory/hooks/use-inventory";
import { useCreatePurchaseOrder } from "@/features/purchase-orders/hooks/use-purchase-orders";
import { SupplierItem } from "@/features/suppliers/types/suppliers.types";
import { PurchaseOrderItemData } from "@/features/purchase-orders/types/purchase-orders.types";

interface PoDraftRow {
  supplierItemId: string;
  ingredientId: string;
  quantity: number;
}

interface CreatePoModalProps {
  open: boolean;
  initialSupplierId?: string;
  onClose: () => void;
  onSuccess?: (po: PurchaseOrderItemData) => void;
}

function normalizeName(name: string) {
  return name
    .replace(/\([^)]*\)/g, "")
    .trim()
    .toLowerCase();
}

export default function CreatePoModal({
  open,
  initialSupplierId,
  onClose,
  onSuccess,
}: CreatePoModalProps) {
  const { data: suppliers = [], isLoading: loadingSuppliers } = useSuppliers();
  const { data: inventory = [] } = useInventory();
  const createPoMutation = useCreatePurchaseOrder();

  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(initialSupplierId || "");
  const [rows, setRows] = useState<PoDraftRow[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const activeSupplier = useMemo(() => {
    if (suppliers.length === 0) return undefined;
    return (
      suppliers.find((s) => s.id === (selectedSupplierId || initialSupplierId)) ||
      suppliers[0]
    );
  }, [suppliers, selectedSupplierId, initialSupplierId]);

  const catalog: SupplierItem[] = useMemo(() => {
    return (activeSupplier?.supplierItems || activeSupplier?.items || []).filter(
      (it) => it.isAvailable !== false
    );
  }, [activeSupplier]);

  const matchIngredientId = (itemName: string) => {
    const clean = normalizeName(itemName);
    const matched = inventory.find((ing) => {
      const ingNorm = normalizeName(ing.name);
      return ingNorm.includes(clean) || clean.includes(ingNorm);
    });
    return matched?.id || "";
  };

  // Pastikan selalu ada minimal 1 baris valid saat modal terbuka
  const effectiveRows: PoDraftRow[] = useMemo(() => {
    if (rows.length > 0) return rows;
    if (catalog.length > 0) {
      return [
        {
          supplierItemId: catalog[0].id,
          ingredientId: matchIngredientId(catalog[0].name),
          quantity: 10,
        },
      ];
    }
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, catalog, inventory]);

  const handleSupplierChange = (supId: string) => {
    setSelectedSupplierId(supId);
    setFormError(null);
    const sup = suppliers.find((s) => s.id === supId);
    const items = (sup?.supplierItems || sup?.items || []).filter(
      (it) => it.isAvailable !== false
    );
    if (items.length > 0) {
      setRows([
        {
          supplierItemId: items[0].id,
          ingredientId: matchIngredientId(items[0].name),
          quantity: 10,
        },
      ]);
    } else {
      setRows([]);
    }
  };

  const handleRowChange = (
    idx: number,
    field: keyof PoDraftRow,
    value: string | number
  ) => {
    setFormError(null);
    const base = [...effectiveRows];
    const current = base[idx];
    if (!current) return;

    if (field === "supplierItemId") {
      const supItem = catalog.find((c) => c.id === value);
      base[idx] = {
        ...current,
        supplierItemId: String(value),
        ingredientId: supItem ? matchIngredientId(supItem.name) : current.ingredientId,
      };
    } else if (field === "ingredientId") {
      base[idx] = { ...current, ingredientId: String(value) };
    } else {
      base[idx] = { ...current, quantity: Math.max(0.01, Number(value) || 0) };
    }
    setRows(base);
  };

  const handleAddRow = () => {
    if (catalog.length === 0) return;
    const usedIds = new Set(effectiveRows.map((r) => r.supplierItemId));
    const nextItem = catalog.find((c) => !usedIds.has(c.id)) || catalog[0];
    setRows([
      ...effectiveRows,
      {
        supplierItemId: nextItem.id,
        ingredientId: matchIngredientId(nextItem.name),
        quantity: 10,
      },
    ]);
  };

  const handleRemoveRow = (idx: number) => {
    setRows(effectiveRows.filter((_, i) => i !== idx));
  };

  const totalAmount = useMemo(() => {
    return effectiveRows.reduce((sum, row) => {
      const supItem = catalog.find((c) => c.id === row.supplierItemId);
      const price = Number(supItem?.price || 0);
      return sum + price * (Number(row.quantity) || 0);
    }, 0);
  }, [effectiveRows, catalog]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!activeSupplier) {
      setFormError("Mitra pemasok wajib dipilih.");
      return;
    }

    if (effectiveRows.length === 0) {
      setFormError("Pemasok ini belum memiliki item katalog tersedia.");
      return;
    }

    // Validasi stok & duplikasi item
    const qtyByItem = new Map<string, number>();
    for (const row of effectiveRows) {
      if (!row.supplierItemId || row.quantity <= 0) {
        setFormError("Setiap item harus dipilih dan memiliki jumlah lebih dari 0.");
        return;
      }
      qtyByItem.set(
        row.supplierItemId,
        (qtyByItem.get(row.supplierItemId) || 0) + Number(row.quantity)
      );
    }

    for (const [itemId, totalQty] of qtyByItem.entries()) {
      const supItem = catalog.find((c) => c.id === itemId);
      if (!supItem) continue;
      const avail = Number(supItem.stockQty ?? supItem.stock ?? 0);
      if (avail < totalQty) {
        setFormError(
          `Stok "${supItem.name}" di katalog pemasok tidak cukup (tersedia ${avail} ${supItem.unit}, diminta ${totalQty} ${supItem.unit}).`
        );
        return;
      }
    }

    const itemsPayload = effectiveRows.map((row) => {
      const supItem = catalog.find((c) => c.id === row.supplierItemId);
      return {
        supplierItemId: row.supplierItemId,
        ingredientId: row.ingredientId || undefined,
        quantity: Number(row.quantity),
        price: Number(supItem?.price || 0),
      };
    });

    createPoMutation.mutate(
      {
        supplierId: activeSupplier.id,
        totalAmount,
        items: itemsPayload,
      },
      {
        onSuccess: (po) => {
          setRows([]);
          setFormError(null);
          if (onSuccess) onSuccess(po);
          onClose();
        },
        onError: (err) => {
          setFormError(err.message || "Gagal menerbitkan PO.");
        },
      }
    );
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#172033]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-outline-variant/40 shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-outline-variant/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F3EC] text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">add_shopping_cart</span>
            </div>
            <div>
              <h3 className="text-headline-sm font-bold text-[#172033]">
                Buat Purchase Order (PO) ke Pemasok
              </h3>
              <p className="text-xs text-tertiary">
                PO langsung terkirim ke portal pemasok dan terhubung ke inventaris bahan baku owner
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-surface-container flex items-center justify-center text-tertiary cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#B54747]/30 text-xs font-semibold text-[#B54747] flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-[#172033] mb-1.5">
              Mitra Pemasok Resmi *
            </label>
            {loadingSuppliers ? (
              <div className="text-xs text-tertiary p-3 rounded-xl bg-[#F5F8F6]">
                Memuat daftar mitra pemasok...
              </div>
            ) : (
              <select
                value={activeSupplier?.id || ""}
                onChange={(e) => handleSupplierChange(e.target.value)}
                className="w-full h-11 px-4 rounded-xl border border-outline-variant/50 bg-white text-sm text-[#172033] focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              >
                {suppliers.map((s) => {
                  const count = (s.supplierItems || s.items || []).filter(
                    (it) => it.isAvailable !== false
                  ).length;
                  return (
                    <option key={s.id} value={s.id}>
                      {s.name} ({count} Komoditas Tersedia)
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#172033]">
                Daftar Komoditas Katalog Pemasok *
              </label>
              {catalog.length > 0 && (
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Tambah Item</span>
                </button>
              )}
            </div>

            {catalog.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FFF9E6] border border-[#B7791F]/30 text-xs text-[#B7791F]">
                Pemasok ini belum memiliki item aktif di katalognya. Minta pemasok menambahkan komoditas di portal Pemasok.
              </div>
            ) : (
              <div className="space-y-3">
                {effectiveRows.map((row, idx) => {
                  const supItem = catalog.find((c) => c.id === row.supplierItemId);
                  const availStock = Number(supItem?.stockQty ?? supItem?.stock ?? 0);
                  const rowSubtotal = Number(supItem?.price || 0) * (Number(row.quantity) || 0);

                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-[#F5F8F6] border border-outline-variant/35 space-y-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <div className="flex-1">
                          <label className="block text-[10px] font-bold text-tertiary uppercase mb-1">
                            Komoditas dari Katalog Pemasok
                          </label>
                          <select
                            value={row.supplierItemId}
                            onChange={(e) =>
                              handleRowChange(idx, "supplierItemId", e.target.value)
                            }
                            className="w-full h-10 px-3 rounded-xl border border-outline-variant/50 bg-white text-xs text-[#172033]"
                          >
                            {catalog.map((c) => {
                              const st = Number(c.stockQty ?? c.stock ?? 0);
                              return (
                                <option key={c.id} value={c.id}>
                                  {c.name} — Rp {Number(c.price).toLocaleString("id-ID")}/{c.unit} (Stok: {st} {c.unit})
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div className="w-28">
                          <label className="block text-[10px] font-bold text-tertiary uppercase mb-1">
                            Qty ({supItem?.unit || "unit"})
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={availStock > 0 ? availStock : undefined}
                            step="any"
                            required
                            value={row.quantity}
                            onChange={(e) =>
                              handleRowChange(idx, "quantity", Number(e.target.value))
                            }
                            className="w-full h-10 px-3 rounded-xl border border-outline-variant/50 bg-white text-xs font-mono font-bold text-[#172033]"
                          />
                        </div>

                        {effectiveRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            className="mt-5 w-8 h-8 rounded-lg hover:bg-error/10 text-tertiary hover:text-error flex items-center justify-center cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        <div className="flex-1">
                          <label className="block text-[10px] font-bold text-tertiary uppercase mb-1">
                            Masuk ke Bahan Baku Gudang Owner (Saat QC Lolos)
                          </label>
                          <select
                            value={row.ingredientId}
                            onChange={(e) =>
                              handleRowChange(idx, "ingredientId", e.target.value)
                            }
                            className="w-full h-9 px-3 rounded-lg border border-outline-variant/40 bg-white text-[11px] text-[#172033]"
                          >
                            <option value="">Otomatis cocokkan / buat bahan baku baru saat QC</option>
                            {inventory.map((ing) => (
                              <option key={ing.id} value={ing.id}>
                                {ing.name} (Stok saat ini: {ing.stock} {ing.unit})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[10px] text-tertiary block">Subtotal Item</span>
                          <span className="text-xs font-mono font-bold text-primary">
                            Rp {Math.round(rowSubtotal).toLocaleString("id-ID")}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-[#E8F3EC] border border-primary/20 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-primary block">Total Nilai Purchase Order</span>
              <span className="text-[11px] text-[#2B4D41]">
                Status awal: Terkirim ke Pemasok • Stok katalog berkurang saat pemasok konfirmasi
              </span>
            </div>
            <div className="text-headline-sm font-mono font-bold text-primary">
              Rp {Math.round(totalAmount).toLocaleString("id-ID")}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-outline-variant/30">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-5 rounded-xl border border-outline-variant/50 text-xs font-bold text-tertiary hover:bg-surface-container-low cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={createPoMutation.isPending || catalog.length === 0}
              className="h-11 px-6 rounded-xl bg-primary text-white hover:bg-[#0D6038] text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              {createPoMutation.isPending ? "Mengirim ke Pemasok..." : "Kirim PO ke Pemasok"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
