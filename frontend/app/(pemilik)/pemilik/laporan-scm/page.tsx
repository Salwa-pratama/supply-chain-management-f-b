"use client";

import { useMemo } from "react";
import { useSuppliers } from "@/features/suppliers/hooks/use-suppliers";
import { usePurchaseOrders } from "@/features/purchase-orders/hooks/use-purchase-orders";
import { useInventory, useStockMovements } from "@/features/inventory/hooks/use-inventory";

function rupiah(n: number | string) {
  return "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
}

export default function PemilikLaporanScmPage() {
  const { data: dbSuppliers = [], isLoading: loadingSuppliers } = useSuppliers();
  const { data: dbPOs = [], isLoading: loadingPOs } = usePurchaseOrders();
  const { data: inventory = [] } = useInventory();
  const { data: movements = [] } = useStockMovements();

  const activePOs = useMemo(
    () => dbPOs.filter((po) => po.status !== "cancelled"),
    [dbPOs]
  );

  const totalPoSpend = useMemo(() => {
    return activePOs.reduce((acc, po) => acc + Number(po.totalAmount || 0), 0);
  }, [activePOs]);

  const receivedPOs = useMemo(() => {
    return dbPOs.filter((po) => po.status === "received");
  }, [dbPOs]);

  const qcPassedPOs = useMemo(() => {
    return receivedPOs.filter((po) => po.qcStatus === "passed");
  }, [receivedPOs]);

  const qcCompletionRate = useMemo(() => {
    if (activePOs.length === 0) return null;
    return Math.round((qcPassedPOs.length / activePOs.length) * 100);
  }, [activePOs, qcPassedPOs]);

  const safeStockPct = useMemo(() => {
    if (inventory.length === 0) return 0;
    const aman = inventory.filter((i) => i.status === "aman").length;
    return Math.round((aman / inventory.length) * 100);
  }, [inventory]);

  const criticalCount = useMemo(() => {
    return inventory.filter((i) => i.status === "kritis" || i.status === "menipis").length;
  }, [inventory]);

  const outMovementCount = useMemo(() => {
    return movements.filter((m) => m.type === "out").length;
  }, [movements]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-semibold text-primary uppercase tracking-wider">
              Analitik Rantai Pasok &amp; Efisiensi Pengadaan
            </span>
            <span className="text-tertiary text-xs">•</span>
            <span className="text-body-sm text-tertiary font-body-sm">
              Laporan Evaluasi Performa SCM
            </span>
          </div>
          <h1 className="text-headline-lg font-headline-lg text-[#172033]">
            Laporan Kinerja Rantai Pasok (SCM)
          </h1>
          <p className="text-body-md font-body-md text-tertiary mt-1">
            Evaluasi pemenuhan PO pemasok, kesehatan stok bahan baku gudang owner, dan log mutasi keluar masuk secara real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="h-11 px-4 rounded-xl border border-[#94B9A9] bg-white text-[#172033] hover:bg-[#E8F3EC] font-label-lg text-label-lg flex items-center gap-2 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Ekspor PDF Eksekutif</span>
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">Pemenuhan PO &amp; QC</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-primary">
            {qcCompletionRate !== null ? `${qcCompletionRate}%` : "-"}
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            {qcPassedPOs.length} dari {activePOs.length} PO Lolos QC
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">Kesehatan Stok Gudang</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-primary">{safeStockPct}%</div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            {criticalCount > 0 ? `${criticalCount} Bahan Perlu Restock` : "Semua Bahan Aman"}
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">Mutasi Pemakaian Bahan</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#172033]">
            {outMovementCount} Log
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            Tercatat dari Kasir &amp; Kitchen
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">Total Volume Pengadaan B2B</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-primary font-mono">
            {rupiah(totalPoSpend)}
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            {loadingPOs ? "..." : `${activePOs.length} Purchase Orders Aktif`}
          </span>
        </div>
      </div>

      {/* Detail Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] space-y-4">
          <h3 className="font-headline-sm text-headline-sm text-[#172033] flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">verified_user</span>
            Rapor Mitra Pemasok Terdaftar
          </h3>
          <div className="space-y-3 pt-2">
            {loadingSuppliers ? (
              <p className="text-xs text-tertiary">Memuat mitra pemasok...</p>
            ) : dbSuppliers.length === 0 ? (
              <p className="text-xs text-tertiary">Belum ada pemasok terdaftar.</p>
            ) : (
              dbSuppliers.map((sup) => {
                const supPOs = activePOs.filter((po) => po.supplierId === sup.id);
                const supPassed = supPOs.filter((po) => po.qcStatus === "passed").length;
                const supPct =
                  supPOs.length > 0 ? `${Math.round((supPassed / supPOs.length) * 100)}%` : "Baru";

                return (
                  <div
                    key={sup.id}
                    className="p-3.5 rounded-xl bg-[#F5F8F6] border border-outline-variant/30 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-[#172033] text-body-sm">{sup.name}</div>
                      <div className="text-xs text-tertiary">
                        Kategori: {sup.category || "Distributor"} • Telp: {sup.phone || "-"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold font-mono text-body-md text-primary">{supPct}</div>
                      <div className="text-[11px] text-tertiary">
                        {supPassed}/{supPOs.length} PO Lolos QC
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] space-y-4">
          <h3 className="font-headline-sm text-headline-sm text-[#172033] flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">inventory_2</span>
            Bahan Baku Perlu Perhatian ({criticalCount})
          </h3>
          <div className="space-y-3 pt-2">
            {criticalCount === 0 ? (
              <div className="p-4 rounded-xl bg-[#E8F3EC] border border-primary/20 text-xs font-semibold text-primary">
                Semua stok bahan baku berada di atas batas minimum aman.
              </div>
            ) : (
              inventory
                .filter((i) => i.status === "kritis" || i.status === "menipis")
                .map((ing) => (
                  <div
                    key={ing.id}
                    className="p-3.5 rounded-xl bg-[#FFF9E6] border border-[#B7791F]/30 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-[#172033] text-body-sm">{ing.name}</div>
                      <div className="text-xs text-tertiary">
                        Sisa: {Number(ing.stock).toLocaleString("id-ID")} {ing.unit} • Minimum:{" "}
                        {Number(ing.minStock).toLocaleString("id-ID")} {ing.unit}
                      </div>
                    </div>
                    <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-white text-[#B7791F] border border-[#B7791F]/30">
                      {ing.status}
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
