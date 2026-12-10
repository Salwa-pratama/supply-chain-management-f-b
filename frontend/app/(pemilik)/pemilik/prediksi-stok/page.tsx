"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  useMLHealth,
  useRegenerateMLData,
  useStockPredictions,
} from "@/features/ml/hooks/use-ml";
import { StockPredictionRow } from "@/features/ml/types/ml.types";

const HORIZONS = [7, 30, 60, 90];

const RISK_STYLE: Record<
  string,
  { label: string; className: string; dot: string }
> = {
  critical: {
    label: "Kritis",
    className: "bg-[#FDF2F2] text-[#B54747] border-[#B54747]/25",
    dot: "bg-[#B54747]",
  },
  high: {
    label: "Tinggi",
    className: "bg-[#FFF7ED] text-[#B45309] border-[#B45309]/25",
    dot: "bg-[#B45309]",
  },
  medium: {
    label: "Sedang",
    className: "bg-[#FFFBEB] text-[#92700A] border-[#92700A]/25",
    dot: "bg-[#92700A]",
  },
  low: {
    label: "Aman",
    className: "bg-[#E8F3EC] text-primary border-primary/25",
    dot: "bg-primary",
  },
};

function riskStyle(level: string) {
  return RISK_STYLE[level] ?? RISK_STYLE.low;
}

function angka(n: number) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(n);
}

export default function PrediksiStokPage() {
  const [horizon, setHorizon] = useState(30);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [riskFilter, setRiskFilter] = useState("all");

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useStockPredictions(horizon);
  const regenerate = useRegenerateMLData();
  const { data: mlHealth } = useMLHealth();
  const isMlOnline =
    mlHealth?.status === "healthy" ||
    (typeof mlHealth?.models_loaded === "object" &&
      Boolean(mlHealth?.models_loaded?.stock_predictor));

  const predictions = data?.predictions ?? [];
  const supplierAlerts = data?.supplier_alerts ?? [];

  const filtered = useMemo(() => {
    if (riskFilter === "all") return predictions;
    return predictions.filter((p) => p.risk_level === riskFilter);
  }, [predictions, riskFilter]);

  const restockCount = useMemo(
    () => predictions.filter((p) => p.recommended_po_qty > 0).length,
    [predictions]
  );

  const criticalCount = predictions.filter(
    (p) => p.risk_level === "critical"
  ).length;
  const highCount = predictions.filter((p) => p.risk_level === "high").length;

  async function handleRegenerate() {
    try {
      await regenerate.mutateAsync();
      await refetch();
    } catch {
      // error sudah ditangani oleh state mutation
    }
  }

  return (
    <>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[12px] font-semibold text-primary uppercase tracking-wider">
              Machine Learning Demand Forecast
            </span>
            <span className="text-tertiary text-xs">•</span>
            <span className="text-body-sm text-tertiary font-body-sm">
              Model Random Forest • Flask ML Service
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                isMlOnline
                  ? "bg-[#E8F3EC] text-primary"
                  : "bg-[#FFF7ED] text-[#B45309]"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isMlOnline ? "bg-primary" : "bg-[#B45309]"
                }`}
              />
              {isMlOnline ? "ML Engine Aktif" : "Mode Heuristik"}
            </span>
          </div>
          <h1 className="text-headline-lg font-headline-lg text-[#172033]">
            Prediksi Stok &amp; Alert Pemasok
          </h1>
          <p className="text-body-md font-body-md text-tertiary mt-1">
            Rekomendasi jumlah pembelian bahan baku berdasarkan pola penjualan
            historis dan performa pemasok.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-11 px-4 rounded-xl border border-outline-variant text-tertiary hover:text-on-surface font-label-md text-label-md flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">
              {isFetching ? "progress_activity" : "refresh"}
            </span>
            <span>Muat Ulang</span>
          </button>
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={regenerate.isPending}
            className="h-11 px-5 rounded-xl bg-primary text-white hover:bg-[#0D6038] font-label-lg text-label-lg flex items-center gap-2 shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
          >
            <span
              className={`material-symbols-outlined text-[18px] ${
                regenerate.isPending ? "animate-spin" : ""
              }`}
            >
              model_training
            </span>
            <span>
              {regenerate.isPending ? "Melatih Model..." : "Latih Ulang Model"}
            </span>
          </button>
        </div>
      </div>

      {/* Horizon selector */}
      <div className="bg-white p-4 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-body-sm text-tertiary">
          <span className="material-symbols-outlined text-primary text-[20px]">
            date_range
          </span>
          <span>Horizon prediksi kebutuhan bahan:</span>
        </div>
        <div className="flex border border-outline-variant/60 rounded-xl p-0.5 bg-[#F5F8F6] w-fit">
          {HORIZONS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizon(h)}
              aria-pressed={horizon === h}
              className={`px-4 py-1.5 rounded-lg font-label-md text-label-md transition-colors ${
                horizon === h
                  ? "bg-surface-container-lowest text-primary shadow-sm font-bold"
                  : "text-tertiary hover:text-on-surface"
              }`}
            >
              {h} Hari
            </button>
          ))}
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">
            Bahan Diprediksi
          </span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#172033]">
            {isLoading ? "..." : `${data?.total_products ?? 0} Item`}
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            Horizon {horizon} hari
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#B54747]/30 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] bg-gradient-to-br from-white to-[#FDF2F2]/30">
          <span className="text-label-md font-label-md text-[#B54747] font-bold">
            Risiko Kritis
          </span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#B54747]">
            {isLoading ? "..." : `${criticalCount} Item`}
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-[#B54747] bg-[#FDF2F2] px-2 py-0.5 rounded-full border border-[#B54747]/20">
            Segera buat PO
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">
            Risiko Tinggi
          </span>
          <div className="mt-2 text-headline-lg font-headline-lg text-[#B45309]">
            {isLoading ? "..." : `${highCount} Item`}
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-[#B45309] bg-[#FFF7ED] px-2 py-0.5 rounded-full">
            Rencanakan pembelian
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
          <span className="text-label-md font-label-md text-tertiary">
            Perlu Restock (PO)
          </span>
          <div className="mt-2 text-headline-lg font-headline-lg text-primary">
            {isLoading ? "..." : `${restockCount} Bahan`}
          </div>
          <span className="inline-block mt-2 text-[11px] font-semibold text-primary bg-[#E8F3EC] px-2 py-0.5 rounded-full">
            Disarankan pesan ke pemasok
          </span>
        </div>
      </div>

      {isError && (
        <div className="bg-[#FDF2F2] border border-[#B54747]/30 text-[#B54747] p-4 rounded-2xl text-body-sm">
          Gagal memuat prediksi: {error?.message || "terjadi kesalahan"}. Pastikan
          backend NestJS dan Flask ML service berjalan.
        </div>
      )}

      {regenerate.isError && (
        <div className="bg-[#FDF2F2] border border-[#B54747]/30 text-[#B54747] p-4 rounded-2xl text-body-sm">
          Gagal melatih ulang model: {(regenerate.error as Error)?.message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Tabel prediksi */}
        <section className="lg:col-span-8 bg-white rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] overflow-hidden">
          <div className="p-5 border-b border-outline-variant/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface">
                Rincian Prediksi Kebutuhan Bahan
              </h2>
              <p className="text-body-sm text-[12px] text-tertiary">
                Klik baris untuk melihat detail reorder point.
              </p>
            </div>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              aria-label="Filter risiko"
              className="h-9 px-3 rounded-lg border border-outline-variant/60 bg-[#F5F8F6] text-body-sm"
            >
              <option value="all">Semua Risiko</option>
              <option value="critical">Kritis</option>
              <option value="high">Tinggi</option>
              <option value="medium">Sedang</option>
              <option value="low">Aman</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#F5F8F6] text-tertiary text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3 font-semibold">Bahan Baku</th>
                  <th className="px-3 py-3 font-semibold text-right">Stok</th>
                  <th className="px-3 py-3 font-semibold text-right">Min</th>
                  <th className="px-3 py-3 font-semibold text-right">
                    Prediksi {horizon}h
                  </th>
                  <th className="px-3 py-3 font-semibold text-right">Rekom. PO</th>
                  <th className="px-3 py-3 font-semibold text-center">Risiko</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {isLoading &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-5 py-4" colSpan={7}>
                        <div className="h-4 bg-surface-container rounded w-full" />
                      </td>
                    </tr>
                  ))}

                {!isLoading && filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-tertiary">
                      <span className="material-symbols-outlined text-[32px] block mb-2">
                        inventory_2
                      </span>
                      Belum ada data prediksi. Tambahkan bahan baku atau latih ulang
                      model.
                    </td>
                  </tr>
                )}

                {filtered.map((p) => (
                  <PredictionRow
                    key={p.product_id}
                    row={p}
                    horizon={horizon}
                    expanded={expanded === p.product_id}
                    onToggle={() =>
                      setExpanded(
                        expanded === p.product_id ? null : p.product_id
                      )
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Supplier alerts */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] p-5">
            <div className="flex items-center gap-2 mb-1">
              <span className="material-symbols-outlined text-[#B54747] text-[20px]">
                local_shipping
              </span>
              <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface">
                Alert Pemasok
              </h2>
            </div>
            <p className="text-body-sm text-[12px] text-tertiary mb-4">
              Pemasok dengan bahan di bawah batas minimum.
            </p>

            {supplierAlerts.length === 0 ? (
              <div className="text-center py-8 text-tertiary">
                <span className="material-symbols-outlined text-[32px] block mb-2 text-primary">
                  verified
                </span>
                <p className="text-body-sm">
                  Tidak ada pemasok berisiko saat ini.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {supplierAlerts.map((s) => {
                  const st = riskStyle(s.risk_level);
                  return (
                    <li
                      key={s.supplier_id}
                      className={`rounded-xl border p-3.5 ${st.className}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-label-md text-label-md font-bold">
                            {s.supplier_name}
                          </p>
                          <p className="text-[11px] opacity-80 capitalize">
                            {s.category}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/70 border ${st.className}`}
                        >
                          {st.label}
                        </span>
                      </div>
                      {s.recommended_action && (
                        <p className="text-[11px] mt-2 opacity-90">
                          {s.recommended_action}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="bg-[#F5F8F6] rounded-2xl border border-outline-variant/35 p-5 text-body-sm text-tertiary">
            <div className="flex items-center gap-2 mb-2 text-on-surface font-label-md font-bold">
              <span className="material-symbols-outlined text-primary text-[18px]">
                info
              </span>
              Cara kerja prediksi
            </div>
            <p>
              Model mempelajari pola penjualan harian, kategori produk, lead time,
              dan reliabilitas pemasok. Rekomendasi PO = prediksi kebutuhan +
              safety stock − stok saat ini.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}

function PredictionRow({
  row,
  horizon,
  expanded,
  onToggle,
}: {
  row: StockPredictionRow;
  horizon: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const st = riskStyle(row.risk_level);
  const coverage =
    row.current_stock + row.recommended_po_qty > 0
      ? Math.min(
          100,
          Math.round(
            (row.current_stock /
              Math.max(1, row.current_stock + row.recommended_po_qty)) *
              100
          )
        )
      : 0;

  return (
    <>
      <tr
        onClick={onToggle}
        className="cursor-pointer hover:bg-[#F9FBFA] transition-colors"
      >
        <td className="px-5 py-3.5">
          <div className="font-label-md text-label-md font-semibold text-on-surface">
            {row.product_name}
          </div>
          <div className="text-[11px] text-tertiary capitalize">
            {row.category}
          </div>
        </td>
        <td className="px-3 py-3.5 text-right font-semibold text-on-surface">
          {angka(row.current_stock)}{" "}
          <span className="text-[10px] text-tertiary font-normal">
            {row.unit}
          </span>
        </td>
        <td className="px-3 py-3.5 text-right text-tertiary">
          {angka(row.min_stock)}
        </td>
        <td className="px-3 py-3.5 text-right font-semibold text-primary">
          {angka(row.total_predicted)}
        </td>
        <td className="px-3 py-3.5 text-right">
          <span
            className={
              row.recommended_po_qty > 0
                ? "font-bold text-[#172033]"
                : "text-tertiary"
            }
          >
            {angka(row.recommended_po_qty)}
          </span>
        </td>
        <td className="px-3 py-3.5 text-center">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${st.className}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
            {st.label}
          </span>
        </td>
        <td className="px-3 py-3.5 text-tertiary">
          <span className="material-symbols-outlined text-[18px]">
            {expanded ? "expand_less" : "expand_more"}
          </span>
        </td>
      </tr>

      {expanded && (
        <tr className="bg-[#F9FBFA]">
          <td colSpan={7} className="px-5 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-tertiary font-semibold">
                  Reorder Point &amp; Pemakaian
                </p>
                <p className="font-headline-sm font-bold text-on-surface">
                  {angka(row.recommended_reorder_point)} {row.unit}
                </p>
                {row.avg_daily_usage !== undefined && (
                  <p className="text-[11px] text-tertiary mt-0.5">
                    ~{angka(row.avg_daily_usage)} {row.unit}/hari
                    {row.days_to_stockout !== undefined && row.days_to_stockout < 999
                      ? ` • Habis dlm ${angka(row.days_to_stockout)} hari`
                      : ""}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-tertiary font-semibold">
                  Confidence Model
                </p>
                <p className="font-headline-sm font-bold text-on-surface">
                  {Math.round((row.confidence || 0) * 100)}%
                </p>
                {row.preferred_supplier_name && (
                  <p className="text-[11px] text-tertiary mt-0.5">
                    Pemasok: {row.preferred_supplier_name}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-tertiary font-semibold">
                  Cakupan Stok vs Kebutuhan
                </p>
                <div className="h-2.5 bg-surface-container rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: `${coverage}%` }}
                  />
                </div>
                <p className="text-[11px] text-tertiary mt-1">
                  {coverage}% kebutuhan {horizon} hari tercakup stok saat ini.
                </p>
              </div>
              <div className="sm:text-right">
                {row.recommended_po_qty > 0 && (
                  <Link
                    href="/pemilik/pembelian"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white hover:bg-[#0D6038] text-[12px] font-bold shadow-sm transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      add_shopping_cart
                    </span>
                    Buat PO Restock
                  </Link>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
