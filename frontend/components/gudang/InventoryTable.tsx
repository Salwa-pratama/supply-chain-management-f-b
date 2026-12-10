"use client";

import { useMemo, useState } from "react";
import { type ItemGudang, type StatusStok } from "@/lib/gudang-data";
import { useInventory } from "@/features/inventory/hooks/use-inventory";

const STATUS: Record<StatusStok, { label: string; badge: string; dot: string }> = {
  safe: {
    label: "Stok Aman",
    badge:
      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-[#E8F3EC] text-[#137A48] border border-[#137A48]/30 font-semibold whitespace-nowrap",
    dot: "w-1.5 h-1.5 rounded-full bg-[#137A48]",
  },
  warning: {
    label: "Stok Menipis",
    badge:
      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-[#FFF9E6] text-[#B7791F] border border-[#B7791F]/30 font-semibold whitespace-nowrap",
    dot: "w-1.5 h-1.5 rounded-full bg-[#D99A25]",
  },
  empty: {
    label: "Stok Habis",
    badge:
      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-[#FDF2F2] text-error border border-error/30 font-bold whitespace-nowrap",
    dot: "w-1.5 h-1.5 rounded-full bg-error",
  },
};

type InventoryRow = Omit<ItemGudang, "kategori" | "vendorKey"> & {
  kategori: string;
  vendorKey: string;
};

type Aksi = {
  onOpname: () => void;
  onPO: (nama: string) => void;
};

function BarisInventaris({ r, onOpname, onPO }: { r: InventoryRow } & Aksi) {
  const habis = r.status === "empty";
  const st = STATUS[r.status];
  return (
    <tr
      className={
        habis
          ? "bg-[#FDF2F2]/40 hover:bg-[#FDF2F2]/70 transition-colors"
          : "hover:bg-[#F9FBFA] transition-colors"
      }
    >
      <td
        className={
          habis
            ? "px-3.5 py-2.5 font-mono font-semibold text-error text-[11px] whitespace-nowrap"
            : "px-3.5 py-2.5 font-mono font-semibold text-primary text-[11px] whitespace-nowrap"
        }
      >
        {r.sku}
      </td>
      <td className="px-3.5 py-2.5">
        <div
          className={
            habis
              ? "text-[13px] font-bold text-error flex items-center gap-1"
              : "text-[13px] font-semibold text-on-surface"
          }
        >
          <span>{r.name}</span>
          {habis && <span className="material-symbols-outlined text-[15px]">priority_high</span>}
        </div>
        <div className="text-[11px] text-tertiary">{r.sub}</div>
      </td>
      <td className="px-3.5 py-2.5 whitespace-nowrap">
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] bg-surface-container-low text-on-surface-variant font-medium">
          {r.kategoriLabel}
        </span>
      </td>
      <td className="px-3.5 py-2.5 text-[12px] text-[#172033]">{r.vendor}</td>
      <td className={`px-3.5 py-2.5 text-right text-[13px] whitespace-nowrap ${r.stokCls}`}>{r.stok}</td>
      <td className="px-3.5 py-2.5 text-right text-tertiary text-[12px] whitespace-nowrap">{r.min}</td>
      <td className="px-3.5 py-2.5 whitespace-nowrap">
        <span className="inline-flex items-center gap-1 text-[12px] text-tertiary">
          <span className={r.lokIconCls}>{r.lokIcon}</span> {r.lokasi}
        </span>
      </td>
      <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
        <span className={st.badge}>
          <span className={st.dot} /> {st.label}
        </span>
      </td>
      <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            className={
              habis
                ? "p-1.5 text-tertiary hover:text-error hover:bg-error-container/30 rounded-lg transition-colors"
                : "p-1.5 text-tertiary hover:text-primary hover:bg-[#E8F3EC] rounded-lg transition-colors"
            }
            title="Lihat Detail"
          >
            <span className="material-symbols-outlined text-[18px]">visibility</span>
          </button>
          {habis ? (
            <button
              type="button"
              onClick={() => onPO(r.name)}
              className="px-2.5 py-1 bg-error text-white rounded-lg text-label-sm font-label-sm font-bold hover:bg-red-700 shadow-sm transition-colors flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">bolt</span> PO Darurat
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpname}
                className="p-1.5 text-tertiary hover:text-primary hover:bg-[#E8F3EC] rounded-lg transition-colors"
                title="Koreksi Mutasi"
              >
                <span className="material-symbols-outlined text-[18px]">sync_alt</span>
              </button>
              <button
                type="button"
                onClick={() => onPO(r.name)}
                className="px-2 py-1 bg-[#137A48] text-white rounded-lg text-label-sm font-label-sm font-semibold hover:bg-[#0D6038] transition-colors"
                title="Buat PO Cepat"
              >
                + PO
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function InventoryTable({ onOpname, onPO, onAdd }: Aksi & { onAdd: () => void }) {
  const { data: dbItems } = useInventory();
  const [cari, setCari] = useState("");
  const [kategori, setKategori] = useState("all");
  const [status, setStatus] = useState("all");
  const [pemasok, setPemasok] = useState("all");

  const inventoryList: InventoryRow[] = useMemo(() => {
    if (dbItems && dbItems.length > 0) {
      return dbItems.map((item, idx) => {
        const isWarning = item.status === "menipis";
        const isEmpty = item.status === "kritis" || Number(item.stock) <= 0;
        const currentStatus: StatusStok = isEmpty ? "empty" : isWarning ? "warning" : "safe";
        const cat = (item.category?.toLowerCase() || "minuman") as ItemGudang["kategori"];
        const vendorName = item.preferredSupplier?.name || "Belum Ditentukan";
        return {
          sku: `SKU-BPR-${String(idx + 1).padStart(3, "0")}`,
          name: item.name,
          sub: `Bahan Baku - Satuan ${item.unit}`,
          kategori: cat,
          kategoriLabel: item.category ? item.category.charAt(0).toUpperCase() + item.category.slice(1) : "Bahan",
          vendor: vendorName,
          vendorKey: vendorName,
          stok: `${Number(item.stock).toLocaleString("id-ID")} ${item.unit}`,
          stokCls: isEmpty ? "font-bold text-error" : isWarning ? "font-bold text-[#B7791F]" : "font-bold text-primary",
          min: `${Number(item.minStock).toLocaleString("id-ID")} ${item.unit}`,
          lokIcon: item.locationRack?.toLowerCase().includes("chiller") ? "kitchen" : "inventory_2",
          lokIconCls: "material-symbols-outlined text-[16px] text-primary",
          lokasi: item.locationRack || "Gudang Utama",
          status: currentStatus,
        };
      });
    }
    return [];
  }, [dbItems]);

  const rows = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return inventoryList.filter(
      (r) =>
        (kategori === "all" || r.kategori === kategori) &&
        (status === "all" || r.status === status) &&
        (pemasok === "all" || r.vendorKey === pemasok) &&
        (!q || [r.sku, r.name, r.sub, r.vendor].some((t) => t.toLowerCase().includes(q))),
    );
  }, [cari, kategori, status, pemasok, inventoryList]);
  const vendorOptions = useMemo(
    () => Array.from(new Set(inventoryList.map((i) => i.vendor).filter(Boolean))),
    [inventoryList]
  );

  const label = rows.length === 0 ? "0" : `1 - ${rows.length}`;

  return (
    <div className="bg-white rounded-2xl border border-[#94B9A9]/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] overflow-hidden">
      {/* Toolbar Filter & Search */}
      <div className="p-4 border-b border-outline-variant/25 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Search Item */}
          <div className="relative w-full sm:w-56">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[17px]">
              search
            </span>
            <input
              className="w-full bg-[#FFFFFF] border border-[#94B9A9]/60 rounded-xl pl-9 pr-3 py-1.5 text-[12px] focus:border-primary-container focus:ring-2 focus:ring-[#137A48]/15 outline-none placeholder:text-[#7B8794]"
              placeholder="Cari nama barang / SKU..."
              type="text"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
            />
          </div>
          {/* Kategori Filter */}
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] text-[#7B8794] hidden sm:inline">Kategori:</label>
            <select
              className="bg-white border border-[#94B9A9]/60 rounded-xl px-2.5 py-1.5 text-[12px] text-on-surface focus:border-primary-container outline-none"
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
            >
              <option value="all">Semua Kategori</option>
              <option value="makanan">Bahan Makanan</option>
              <option value="minuman">Bahan Minuman</option>
              <option value="coffee">Coffee</option>
              <option value="dairy">Dairy</option>
              <option value="flavor">Flavor</option>
              <option value="packaging">Packaging</option>
            </select>
          </div>
          {/* Status Stok Filter */}
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] text-[#7B8794] hidden sm:inline">Status:</label>
            <select
              className="bg-white border border-[#94B9A9]/60 rounded-xl px-2.5 py-1.5 text-[12px] text-on-surface focus:border-primary-container outline-none"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">Semua Status</option>
              <option value="safe">Stok Aman</option>
              <option value="warning">Stok Menipis</option>
              <option value="empty">Stok Habis</option>
            </select>
          </div>
          {/* Pemasok Filter */}
          <div className="flex items-center gap-1.5">
            <select
              className="bg-white border border-[#94B9A9]/60 rounded-xl px-2.5 py-1.5 text-[12px] text-on-surface focus:border-primary-container outline-none"
              value={pemasok}
              onChange={(e) => setPemasok(e.target.value)}
            >
              <option value="all">Semua Pemasok Mitra</option>
              {vendorOptions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
        {/* Add Item CTA */}
        <button
          className="shrink-0 bg-primary-container hover:bg-[#0D6038] text-white px-3.5 py-2 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 shadow-sm transition-all duration-150 active:scale-[0.98]"
          onClick={onAdd}
        >
          <span className="material-symbols-outlined text-[16px]">add_box</span>
          <span>+ Tambah Barang Baru</span>
        </button>
      </div>
      {/* Responsive Data Table */}
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-[920px]">
          <thead>
            <tr className="bg-[#F5F8F6] text-[#7B8794] text-[11px] uppercase tracking-wider h-10 border-b border-outline-variant/30">
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Kode Barang</th>
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Nama Barang</th>
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Kategori</th>
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Pemasok Utama</th>
              <th className="px-3.5 py-2.5 font-semibold text-right whitespace-nowrap">Stok Fisik</th>
              <th className="px-3.5 py-2.5 font-semibold text-right whitespace-nowrap">Batas Min.</th>
              <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Lokasi</th>
              <th className="px-3.5 py-2.5 font-semibold text-center whitespace-nowrap">Status</th>
              <th className="px-3.5 py-2.5 font-semibold text-center whitespace-nowrap">Aksi Cepat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/20 text-[12.5px]">
            {/* Row 1: Biji Kopi Arabika Lintong (Menipis) */}
            {/* Row 2: Susu Segar Pasteurisasi (Aman) */}
            {/* Row 3: Sirup Karamel Monin (Menipis) */}
            {/* Row 4: Alpukat Mentega Super (HABIS / MERAH) */}
            {/* Row 5: Beras Rojolele Super (Aman) */}
            {/* Row 6: Paper Cup Hot 12oz (Aman) */}
            {/* Row 7: Kertas Thermal Printer Kasir 80mm (Menipis) */}
            {rows.map((r) => (
              <BarisInventaris key={r.sku} r={r} onOpname={onOpname} onPO={onPO} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-5 py-10 text-center text-tertiary">
                  Tidak ada barang yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {/* Summary Footer */}
      <div className="px-4 py-3 bg-[#F5F8F6]/60 border-t border-outline-variant/25 flex items-center justify-between text-[12px] text-tertiary">
        <div>
          Menampilkan <span className="font-bold text-on-surface">{label}</span> dari{" "}
          <span className="font-bold text-on-surface">{inventoryList.length}</span> jenis persediaan gudang
        </div>
        <span className="text-[11px] font-medium text-primary">Sinkronisasi real-time aktif</span>
      </div>
    </div>
  );
}
