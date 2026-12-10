"use client";

import { useMemo, useState } from "react";
import { useOrders } from "@/features/orders/hooks/use-orders";
import { OrderItemData } from "@/features/orders/types/orders.types";

const STATUS_STYLE: Record<string, string> = {
  paid: "bg-[#E8F3EC] text-primary border-primary/25",
  completed: "bg-[#E8F3EC] text-primary border-primary/25",
  pending: "bg-[#FFF7ED] text-[#B45309] border-[#B45309]/25",
  preparing: "bg-[#EFF6FF] text-[#1D4ED8] border-[#1D4ED8]/25",
  cancelled: "bg-[#FDF2F2] text-[#B54747] border-[#B54747]/25",
};

function rupiah(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

function waktu(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function KasirRiwayatPage() {
  const { data: orders = [], isLoading, isError, refetch, isFetching } = useOrders();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const cocokStatus = status === "all" || o.status === status;
      const cocokCari =
        !q ||
        o.id.toLowerCase().includes(q) ||
        (o.createdBy?.name || "").toLowerCase().includes(q) ||
        (o.paymentMethod || "").toLowerCase().includes(q);
      return cocokStatus && cocokCari;
    });
  }, [orders, search, status]);

  const totalOmzet = filtered.reduce(
    (sum, o) =>
      o.status === "cancelled" ? sum : sum + Number(o.totalAmount || 0),
    0
  );

  return (
    <main className="flex-1 p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-semibold text-primary uppercase tracking-wider">
              Arsip Transaksi Kasir
            </span>
          </div>
          <h1 className="text-headline-lg font-headline-lg text-[#172033]">
            Riwayat Transaksi
          </h1>
          <p className="text-body-md text-tertiary mt-1">
            Semua transaksi dari terminal POS, lengkap dengan metode bayar dan
            status pembayaran.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="h-11 px-4 rounded-xl border border-outline-variant text-tertiary hover:text-on-surface font-label-md text-label-md flex items-center gap-2 transition-colors disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]">
            {isFetching ? "progress_activity" : "refresh"}
          </span>
          Muat Ulang
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35">
          <span className="text-label-md text-tertiary">Transaksi Ditampilkan</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#172033]">
            {isLoading ? "..." : `${filtered.length} Transaksi`}
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35">
          <span className="text-label-md text-tertiary">Total Omzet</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-primary">
            {isLoading ? "..." : rupiah(totalOmzet)}
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35">
          <span className="text-label-md text-tertiary">Transaksi Pending</span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#B45309]">
            {isLoading
              ? "..."
              : `${orders.filter((o) => o.status === "pending").length} Menunggu`}
          </div>
        </div>
      </div>

      {isError && (
        <div className="bg-[#FDF2F2] border border-[#B54747]/30 text-[#B54747] p-4 rounded-2xl text-body-sm">
          Gagal memuat riwayat transaksi. Pastikan backend berjalan dan Anda
          sudah login.
        </div>
      )}

      <div className="bg-white rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] overflow-hidden">
        <div className="p-5 border-b border-outline-variant/35 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-tertiary text-[20px]">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID transaksi, kasir, atau metode bayar..."
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-outline-variant/60 bg-[#F5F8F6] text-body-sm"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter status"
            className="h-10 px-3 rounded-xl border border-outline-variant/60 bg-[#F5F8F6] text-body-sm"
          >
            <option value="all">Semua Status</option>
            <option value="paid">Lunas (paid)</option>
            <option value="completed">Selesai</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Dibatalkan</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F5F8F6] text-tertiary text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 font-semibold">ID Transaksi</th>
                <th className="px-3 py-3 font-semibold">Waktu</th>
                <th className="px-3 py-3 font-semibold">Tipe</th>
                <th className="px-3 py-3 font-semibold">Metode</th>
                <th className="px-3 py-3 font-semibold text-right">Total</th>
                <th className="px-3 py-3 font-semibold text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-5 py-4" colSpan={6}>
                      <div className="h-4 bg-surface-container rounded w-full" />
                    </td>
                  </tr>
                ))}

              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-tertiary">
                    <span className="material-symbols-outlined text-[32px] block mb-2">
                      receipt_long
                    </span>
                    Belum ada transaksi yang cocok.
                  </td>
                </tr>
              )}

              {filtered.map((o: OrderItemData) => (
                <tr key={o.id} className="hover:bg-[#F9FBFA]">
                  <td className="px-5 py-3.5 font-mono text-[12px] text-on-surface">
                    #TRX-{o.id.slice(0, 8).toUpperCase()}
                  </td>
                  <td className="px-3 py-3.5 text-body-sm text-tertiary">
                    {waktu(o.createdAt)}
                  </td>
                  <td className="px-3 py-3.5 text-body-sm capitalize">
                    {o.orderType}
                  </td>
                  <td className="px-3 py-3.5 text-body-sm uppercase">
                    {o.paymentMethod || "-"}
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold">
                    {rupiah(Number(o.totalAmount || 0))}
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded-full border text-[11px] font-bold capitalize ${
                        STATUS_STYLE[o.status] ||
                        "bg-surface-container text-tertiary border-outline-variant"
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
