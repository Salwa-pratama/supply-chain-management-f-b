"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useKasirStats, useOrders } from "@/features/orders/hooks/use-orders";
import { OrderItemData } from "@/features/orders/types/orders.types";

const subscribeNoop = () => () => {};
const getTodaySnapshot = () => new Date().toDateString();
const getServerSnapshot = () => null;

function rupiah(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function KasirLaporanHarianPage() {
  const { data: orders = [], isLoading } = useOrders();
  const { data: stats } = useKasirStats();

  const todayKey = useSyncExternalStore(
    subscribeNoop,
    getTodaySnapshot,
    getServerSnapshot
  );

  const hariIni = useMemo(() => {
    if (!todayKey) return [];
    return orders.filter(
      (o) => new Date(o.createdAt).toDateString() === todayKey
    );
  }, [orders, todayKey]);

  const omzet = hariIni
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

  const metode = useMemo(() => {
    const map: Record<string, { count: number; total: number }> = {};
    for (const o of hariIni) {
      if (o.status === "cancelled") continue;
      const key = (o.paymentMethod || "lainnya").toLowerCase();
      map[key] = map[key] || { count: 0, total: 0 };
      map[key].count += 1;
      map[key].total += Number(o.totalAmount || 0);
    }
    return map;
  }, [hariIni]);

  const produkTerlaris = useMemo(() => {
    const map: Record<string, { name: string; qty: number; total: number }> = {};
    for (const o of hariIni) {
      if (o.status === "cancelled") continue;
      for (const item of o.orderItems || []) {
        const name = item.product?.name || `Produk ${item.productId.slice(0, 6)}`;
        map[item.productId] = map[item.productId] || { name, qty: 0, total: 0 };
        map[item.productId].qty += Number(item.quantity || 0);
        map[item.productId].total +=
          Number(item.price || 0) * Number(item.quantity || 0);
      }
    }
    return Object.values(map)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [hariIni]);

  return (
    <main className="flex-1 p-6 lg:p-8 space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[12px] font-semibold text-primary uppercase tracking-wider">
            Rekap Operasional Hari Ini
          </span>
        </div>
        <h1 className="text-headline-lg font-headline-lg text-[#172033]">
          Laporan Harian Kasir
        </h1>
        <p className="text-body-md text-tertiary mt-1">
          Ringkasan penjualan, metode pembayaran, dan produk terlaris hari ini.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Total Omzet" value={rupiah(stats?.totalSales ?? omzet)} accent="text-primary" />
        <Stat
          label="Jumlah Transaksi"
          value={`${stats?.transactionCount ?? hariIni.length} Transaksi`}
        />
        <Stat
          label="Rata-rata / Transaksi"
          value={rupiah(
            stats?.avgTicket ??
              (hariIni.length ? omzet / hariIni.length : 0)
          )}
        />
        <Stat
          label="Transaksi Dibatalkan"
          value={`${hariIni.filter((o) => o.status === "cancelled").length} Transaksi`}
          accent="text-[#B54747]"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="bg-white rounded-2xl border border-outline-variant/35 p-5">
          <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface mb-4">
            Metode Pembayaran
          </h2>
          {Object.keys(metode).length === 0 ? (
            <p className="text-body-sm text-tertiary">
              {isLoading ? "Memuat..." : "Belum ada transaksi hari ini."}
            </p>
          ) : (
            <ul className="space-y-3">
              {Object.entries(metode).map(([key, v]) => {
                const pct = omzet > 0 ? Math.round((v.total / omzet) * 100) : 0;
                return (
                  <li key={key}>
                    <div className="flex items-center justify-between text-body-sm mb-1">
                      <span className="font-semibold uppercase text-on-surface">
                        {key}
                      </span>
                      <span className="text-tertiary">
                        {v.count} trx • {rupiah(v.total)}
                      </span>
                    </div>
                    <div className="h-2 bg-surface-container rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-outline-variant/35 p-5">
          <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface mb-4">
            Produk Terlaris
          </h2>
          {produkTerlaris.length === 0 ? (
            <p className="text-body-sm text-tertiary">
              {isLoading ? "Memuat..." : "Belum ada penjualan hari ini."}
            </p>
          ) : (
            <ol className="space-y-2.5">
              {produkTerlaris.map((p, i) => (
                <li
                  key={p.name}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#F9FBFA] border border-outline-variant/40"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#E8F3EC] text-primary text-[11px] font-bold flex items-center justify-center">
                      {i + 1}
                    </span>
                    <span className="font-label-md text-label-md font-semibold text-on-surface">
                      {p.name}
                    </span>
                  </span>
                  <span className="text-body-sm text-tertiary">
                    {p.qty} terjual • {rupiah(p.total)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="bg-white rounded-2xl border border-outline-variant/35 overflow-hidden">
        <div className="p-5 border-b border-outline-variant/35">
          <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface">
            Daftar Transaksi Hari Ini
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F5F8F6] text-tertiary text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 font-semibold">ID</th>
                <th className="px-3 py-3 font-semibold">Jam</th>
                <th className="px-3 py-3 font-semibold">Metode</th>
                <th className="px-3 py-3 font-semibold text-center">Status</th>
                <th className="px-3 py-3 font-semibold text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {hariIni.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-tertiary">
                    {isLoading ? "Memuat transaksi..." : "Belum ada transaksi hari ini."}
                  </td>
                </tr>
              )}
              {hariIni.map((o: OrderItemData) => (
                <tr key={o.id} className="hover:bg-[#F9FBFA]">
                  <td className="px-5 py-3 font-mono text-[12px]">
                    #TRX-{o.id.slice(0, 8).toUpperCase()}
                  </td>
                  <td className="px-3 py-3 text-body-sm text-tertiary">
                    {new Date(o.createdAt).toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-3 py-3 text-body-sm uppercase">
                    {o.paymentMethod || "-"}
                  </td>
                  <td className="px-3 py-3 text-center text-body-sm capitalize">
                    {o.status}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold">
                    {rupiah(Number(o.totalAmount || 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function Stat({
  label,
  value,
  accent = "text-[#172033]",
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-outline-variant/35">
      <span className="text-label-md text-tertiary">{label}</span>
      <div className={`mt-2 text-headline-lg font-headline-lg ${accent}`}>
        {value}
      </div>
    </div>
  );
}
