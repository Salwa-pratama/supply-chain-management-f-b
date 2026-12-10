"use client";

import { useMemo, useState } from "react";
import {
  useCancelPurchaseOrder,
  usePurchaseOrders,
  useVerifyQc,
} from "@/features/purchase-orders/hooks/use-purchase-orders";
import { PurchaseOrderItemData } from "@/features/purchase-orders/types/purchase-orders.types";
import CreatePoModal from "@/components/purchase-orders/CreatePoModal";

function formatRupiah(num: number | string) {
  return "Rp " + Math.round(Number(num) || 0).toLocaleString("id-ID");
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-[#F5F8F6] text-tertiary border-outline-variant/30" },
  sent: {
    label: "Terkirim • Menunggu Konfirmasi Pemasok",
    cls: "bg-[#FFF9E6] text-[#B7791F] border-[#B7791F]/30",
  },
  confirmed: {
    label: "Dikonfirmasi Pemasok (Stok Dialokasikan)",
    cls: "bg-[#E8F3EC] text-primary border-primary/20",
  },
  shipped: {
    label: "Dalam Pengiriman ke Gerai",
    cls: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
  },
  received: {
    label: "Selesai Diterima & Lolos QC",
    cls: "bg-[#E8F3EC] text-primary border-primary/20",
  },
  cancelled: {
    label: "Dibatalkan",
    cls: "bg-[#FDF2F2] text-[#B54747] border-[#B54747]/30",
  },
};

export default function PemilikPembelianPage() {
  const { data: dbPOs = [], isLoading } = usePurchaseOrders();
  const cancelPoMutation = useCancelPurchaseOrder();
  const verifyQcMutation = useVerifyQc();

  const [filterStatus, setFilterStatus] = useState("all");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailPo, setDetailPo] = useState<PurchaseOrderItemData | null>(null);
  const [confirmArrivalPo, setConfirmArrivalPo] = useState<PurchaseOrderItemData | null>(null);
  const [arrivalNotes, setArrivalNotes] = useState(
    "Barang diterima lengkap oleh Pemilik dalam kondisi baik & masuk stok bahan baku."
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleOpenConfirmArrival = (po: PurchaseOrderItemData) => {
    setArrivalNotes(
      "Barang diterima lengkap oleh Pemilik dalam kondisi baik & masuk stok bahan baku."
    );
    setConfirmArrivalPo(po);
  };

  const handleConfirmArrivalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmArrivalPo) return;

    verifyQcMutation.mutate(
      {
        id: confirmArrivalPo.id,
        qcStatus: "passed",
        qcNotes: arrivalNotes.trim() || "Barang telah sampai & masuk ke stok bahan baku owner.",
      },
      {
        onSuccess: (updated) => {
          setConfirmArrivalPo(null);
          showToast(
            `Barang dari #PO-${updated.id.slice(0, 8).toUpperCase()} telah sampai! Stok bahan baku milik owner otomatis bertambah.`
          );
        },
        onError: (err) => {
          showToast(`Gagal konfirmasi penerimaan: ${err.message}`);
        },
      }
    );
  };

  const totalPengeluaran = useMemo(() => {
    return dbPOs
      .filter((po) => po.status !== "cancelled")
      .reduce((acc, curr) => acc + (Number(curr.totalAmount) || 0), 0);
  }, [dbPOs]);

  const filteredPOs = useMemo(() => {
    if (filterStatus === "all") return dbPOs;
    return dbPOs.filter((po) => po.status === filterStatus);
  }, [dbPOs, filterStatus]);

  const handleCancelPo = (po: PurchaseOrderItemData) => {
    if (!confirm(`Batalkan Purchase Order #PO-${po.id.slice(0, 8).toUpperCase()}?`)) return;
    cancelPoMutation.mutate(po.id, {
      onSuccess: () => {
        showToast(`PO #PO-${po.id.slice(0, 8).toUpperCase()} berhasil dibatalkan.`);
      },
      onError: (err) => {
        showToast(`Gagal membatalkan PO: ${err.message}`);
      },
    });
  };

  return (
    <>
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#172033] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-outline-variant/40 animate-fade-in text-sm font-medium">
          <span className="material-symbols-outlined text-primary text-[20px]">check_circle</span>
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-semibold text-primary uppercase tracking-wider">
              Pengadaan &amp; Purchase Order (PO)
            </span>
            <span className="text-tertiary text-xs">•</span>
            <span className="text-body-sm text-tertiary font-body-sm">
              {isLoading ? "Memuat..." : `${dbPOs.length} Surat Pesanan Tercatat`}
            </span>
          </div>
          <h1 className="text-headline-lg font-headline-lg text-[#172033]">
            Pembelian Bahan Baku &amp; Restock
          </h1>
          <p className="text-body-md font-body-md text-tertiary mt-1">
            Terbitkan surat Purchase Order langsung ke katalog mitra pemasok, pantau konfirmasi alokasi stok, dan kedatangan armada logistik ke gerai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="h-11 px-5 rounded-xl bg-primary text-white hover:bg-[#0D6038] font-label-lg text-label-lg flex items-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add_shopping_cart</span>
            <span>Buat PO Baru</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">Total Nilai Pembelian PO</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-primary font-mono">
            {isLoading ? "..." : formatRupiah(totalPengeluaran)}
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            Terhubung Portal Pemasok
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">PO Diterima &amp; QC Lolos</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#172033]">
            {dbPOs.filter((po) => po.status === "received").length} PO
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            Stok Masuk Gudang
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">PO Dalam Pengiriman</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-primary">
            {dbPOs.filter((po) => po.status === "shipped").length} PO
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            Armada Menuju Gerai
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">PO Menunggu / Diproses</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#172033]">
            {dbPOs.filter((po) => po.status === "sent" || po.status === "confirmed").length} PO
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            Sinkron Pemasok Real-time
          </span>
        </div>
      </div>

      {/* FILTER BUTTONS */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "all", label: `Semua PO (${dbPOs.length})` },
          { id: "sent", label: `Terkirim (${dbPOs.filter((p) => p.status === "sent").length})` },
          { id: "confirmed", label: `Dikonfirmasi (${dbPOs.filter((p) => p.status === "confirmed").length})` },
          { id: "shipped", label: `Dikirim (${dbPOs.filter((p) => p.status === "shipped").length})` },
          { id: "received", label: `Selesai (${dbPOs.filter((p) => p.status === "received").length})` },
          { id: "cancelled", label: `Dibatalkan (${dbPOs.filter((p) => p.status === "cancelled").length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterStatus(tab.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filterStatus === tab.id
                ? "bg-primary text-white shadow-sm"
                : "bg-white border border-outline-variant/40 text-tertiary hover:bg-[#E8F3EC] hover:text-primary"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* PO LIST CARDS */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-outline-variant/35 text-tertiary">
            <span className="material-symbols-outlined animate-spin text-3xl mb-2 text-primary">progress_activity</span>
            <p>Memuat daftar Purchase Order dari database...</p>
          </div>
        ) : filteredPOs.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-outline-variant/35 text-tertiary space-y-3">
            <span className="material-symbols-outlined text-4xl mb-2">receipt_long</span>
            <p className="font-semibold text-on-surface">Tidak ada Purchase Order dengan status ini.</p>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="h-10 px-4 rounded-xl bg-primary text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>Buat PO Sekarang</span>
            </button>
          </div>
        ) : (
          filteredPOs.map((po) => {
            const itemsSummary = (po.purchaseOrderItems || [])
              .map(
                (it) =>
                  `${Number(it.quantity)} ${it.supplierItem?.unit || it.ingredient?.unit || "unit"} ${
                    it.supplierItem?.name || it.ingredient?.name || "Bahan"
                  }`
              )
              .join(" + ");
            const badge = STATUS_BADGE[po.status] || STATUS_BADGE.sent;
            const canCancel = po.status === "sent" || po.status === "confirmed";
            const canConfirmArrival =
              po.status === "shipped" || (po.status === "received" && po.qcStatus !== "passed");

            return (
              <div
                key={po.id}
                className="bg-white rounded-2xl border border-outline-variant/35 p-6 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant/30">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-[#E8F3EC] text-primary flex items-center justify-center font-bold text-xl shrink-0">
                      <span className="material-symbols-outlined text-[26px]">description</span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-headline-sm text-headline-sm font-mono text-[#172033]">
                          #PO-{po.id.slice(0, 8).toUpperCase()}
                        </h3>
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-body-sm text-tertiary mt-0.5">
                        Mitra: <strong className="text-on-surface">{po.supplier?.name || "Mitra Pemasok"}</strong> • Dibuat oleh:{" "}
                        {po.createdBy?.name || "Pemilik"}
                      </p>
                      {po.deliveryNote && (
                        <div className="text-xs text-primary font-semibold mt-1">
                          Surat Jalan: {po.deliveryNote} {po.driverInfo ? `(${po.driverInfo})` : ""}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="text-xs text-tertiary">Total Nilai Faktur</span>
                    <div className="text-headline-sm font-headline-sm font-bold text-primary font-mono">
                      {formatRupiah(po.totalAmount)}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F5F8F6] border border-outline-variant/30 text-body-sm">
                  <span className="text-xs font-bold text-tertiary uppercase">Item Komoditas Dipesan:</span>
                  <div className="font-semibold text-on-surface mt-1">{itemsSummary || "Pesanan Bahan Baku"}</div>
                </div>

                {po.qcNotes && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    <strong>Catatan QC Masuk Gudang:</strong> {po.qcNotes}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {canConfirmArrival && (
                    <button
                      type="button"
                      onClick={() => handleOpenConfirmArrival(po)}
                      disabled={verifyQcMutation.isPending}
                      className="h-9 px-4 rounded-xl bg-primary text-white hover:bg-[#0D6038] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">inventory</span>
                      <span>Konfirmasi Barang Telah Sampai &amp; Masuk Stok</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailPo(po)}
                    className="h-9 px-3.5 rounded-xl border border-outline-variant/50 hover:bg-[#F5F8F6] text-xs font-bold text-on-surface flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                    <span>Detail &amp; Cetak PO</span>
                  </button>
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => handleCancelPo(po)}
                      disabled={cancelPoMutation.isPending}
                      className="h-9 px-3.5 rounded-xl border border-[#B54747]/30 text-[#B54747] hover:bg-[#FDF2F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">cancel</span>
                      <span>Batalkan PO</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Buat PO Baru */}
      <CreatePoModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={(po) => {
          showToast(
            `PO #PO-${po.id.slice(0, 8).toUpperCase()} berhasil dikirim ke ${po.supplier?.name || "Pemasok"}!`
          );
        }}
      />

      {/* Modal Konfirmasi Barang Sampai & Masuk Stok Owner */}
      {confirmArrivalPo && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-outline-variant/30 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E8F3EC] text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]">verified</span>
                </div>
                <div>
                  <h3 className="text-headline-sm font-bold text-[#172033]">
                    Konfirmasi Barang Telah Sampai
                  </h3>
                  <p className="text-xs text-tertiary">
                    #PO-{confirmArrivalPo.id.slice(0, 8).toUpperCase()} •{" "}
                    {confirmArrivalPo.supplier?.name || "Mitra Pemasok"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmArrivalPo(null)}
                className="w-8 h-8 rounded-full hover:bg-surface-container flex items-center justify-center text-tertiary cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmArrivalSubmit} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#F5F8F6] border border-outline-variant/30 space-y-2">
                <span className="text-[11px] font-bold text-tertiary uppercase block">
                  Bahan Baku yang Akan Otomatis Masuk ke Stok Owner:
                </span>
                {(confirmArrivalPo.purchaseOrderItems || []).map((it, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs bg-white p-2.5 rounded-xl border border-outline-variant/20"
                  >
                    <div>
                      <span className="font-bold text-[#172033] block">
                        {it.ingredient?.name || it.supplierItem?.name || "Bahan Baku"}
                      </span>
                      {it.ingredient && it.supplierItem && it.ingredient.unit !== it.supplierItem.unit && (
                        <span className="text-[10px] text-primary">
                          Dikonversi ke satuan gudang ({it.ingredient.unit})
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-bold text-primary">
                      +{Number(it.quantity).toLocaleString("id-ID")}{" "}
                      {it.supplierItem?.unit || it.ingredient?.unit || "unit"}
                    </span>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#172033] mb-1">
                  Catatan Penerimaan &amp; Kondisi Barang
                </label>
                <textarea
                  rows={2}
                  value={arrivalNotes}
                  onChange={(e) => setArrivalNotes(e.target.value)}
                  className="w-full p-3 rounded-xl border border-outline-variant/50 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-xs text-[#172033]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/30">
                <button
                  type="button"
                  onClick={() => setConfirmArrivalPo(null)}
                  className="h-10 px-4 rounded-xl border border-outline-variant/50 text-xs font-bold text-tertiary cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={verifyQcMutation.isPending}
                  className="h-10 px-5 rounded-xl bg-primary text-white hover:bg-[#0D6038] text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  <span>
                    {verifyQcMutation.isPending
                      ? "Memproses Stok..."
                      : "Konfirmasi Sampai & Tambah Stok"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail PO */}
      {detailPo && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-outline-variant/30 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
              <div>
                <h3 className="text-headline-sm font-bold text-[#172033]">
                  Dokumen #PO-{detailPo.id.slice(0, 8).toUpperCase()}
                </h3>
                <p className="text-xs text-tertiary">
                  Mitra: {detailPo.supplier?.name || "Mitra Pemasok"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailPo(null)}
                className="w-8 h-8 rounded-full hover:bg-surface-container flex items-center justify-center text-tertiary cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {(detailPo.purchaseOrderItems || []).map((it, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-[#F5F8F6] border border-outline-variant/25 flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-[#172033]">
                      {it.supplierItem?.name || it.ingredient?.name || "Komoditas"}
                    </div>
                    <div className="text-tertiary">
                      {it.quantity} {it.supplierItem?.unit || it.ingredient?.unit || "unit"} ×{" "}
                      {formatRupiah(it.price)}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-primary">
                    {formatRupiah(Number(it.quantity) * Number(it.price))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-outline-variant/30">
              <span className="font-bold text-sm text-[#172033]">Total Nilai PO</span>
              <span className="font-mono font-bold text-lg text-primary">
                {formatRupiah(detailPo.totalAmount)}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailPo(null)}
                className="h-10 px-4 rounded-xl border border-outline-variant/50 text-xs font-bold text-tertiary cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-10 px-4 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">print</span>
                <span>Cetak PO</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
