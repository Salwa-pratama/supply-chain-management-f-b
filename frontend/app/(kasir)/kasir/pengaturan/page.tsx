"use client";

import { useMemo, useState } from "react";
import {
  useKasirSettings,
  useUpdateKasirSettings,
} from "@/features/kasir-settings/kasir-settings-api";
import { useMyBusiness } from "@/features/business/hooks/use-business";

interface PosSettings {
  outletName: string;
  printerName: string;
  autoPrint: boolean;
  cash: boolean;
  qris: boolean;
  edc: boolean;
  taxRate: number;
}

const STORAGE_KEY = "baper_pos_settings";

function readLocalTaxRate(): number {
  if (typeof window === "undefined") return 10;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { taxRate?: number };
      if (typeof parsed.taxRate === "number") return parsed.taxRate;
    }
  } catch {
    // abaikan data rusak
  }
  return 10;
}

export default function KasirPengaturanPage() {
  const { data: remoteSettings, isLoading } = useKasirSettings();
  const { data: business } = useMyBusiness();
  const updateMutation = useUpdateKasirSettings();

  const [draft, setDraft] = useState<Partial<PosSettings>>({});
  const [saved, setSaved] = useState(false);

  const mainBranch =
    business?.branches?.find((b) => b.isMain) ?? business?.branches?.[0] ?? null;

  const settings: PosSettings = useMemo(() => {
    const base: PosSettings = {
      outletName:
        remoteSettings?.receiptHeader ||
        mainBranch?.name ||
        business?.name ||
        "Gerai Utama BAPER",
      printerName: remoteSettings?.printerName || "Epson TM-T82X",
      autoPrint: remoteSettings?.autoPrintReceipt ?? true,
      cash: remoteSettings?.enableCash ?? true,
      qris: remoteSettings?.enableQris ?? true,
      edc: remoteSettings?.enableEdc ?? true,
      taxRate: readLocalTaxRate(),
    };
    return { ...base, ...draft };
  }, [remoteSettings, mainBranch, business, draft]);

  async function simpan() {
    try {
      await updateMutation.mutateAsync({
        receiptHeader: settings.outletName,
        printerName: settings.printerName,
        autoPrintReceipt: settings.autoPrint,
        enableCash: settings.cash,
        enableQris: settings.qris,
        enableEdc: settings.edc,
      });
      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setSaved(false);
    }
  }

  function updateField<K extends keyof PosSettings>(key: K, value: PosSettings[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function toggle(key: "autoPrint" | "cash" | "qris" | "edc") {
    updateField(key, !settings[key]);
  }

  return (
    <main className="flex-1 p-6 lg:p-8 space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[12px] font-semibold text-primary uppercase tracking-wider">
            Konfigurasi Terminal Kasir
          </span>
        </div>
        <h1 className="text-headline-lg font-headline-lg text-[#172033]">
          Pengaturan POS
        </h1>
        <p className="text-body-md text-tertiary mt-1">
          Pengaturan ini tersinkronisasi otomatis dengan server backend BAPER dan
          berlaku untuk sesi terminal kasir.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Identitas & printer */}
        <section className="bg-white rounded-2xl border border-outline-variant/35 p-6 space-y-4">
          <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">
              storefront
            </span>
            Identitas Outlet
          </h2>

          <div>
            <label
              htmlFor="outletName"
              className="block font-label-md text-label-md font-bold text-on-surface mb-1.5"
            >
              Nama Outlet
            </label>
            <input
              id="outletName"
              type="text"
              value={settings.outletName}
              onChange={(e) => updateField("outletName", e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-outline-variant/60 bg-[#F5F8F6] text-body-sm"
            />
          </div>

          <div>
            <label
              htmlFor="printerName"
              className="block font-label-md text-label-md font-bold text-on-surface mb-1.5"
            >
              Printer Thermal
            </label>
            <input
              id="printerName"
              type="text"
              value={settings.printerName}
              onChange={(e) => updateField("printerName", e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-outline-variant/60 bg-[#F5F8F6] text-body-sm"
            />
          </div>

          <div>
            <label
              htmlFor="taxRate"
              className="block font-label-md text-label-md font-bold text-on-surface mb-1.5"
            >
              Tarif Pajak PB1 (%)
            </label>
            <input
              id="taxRate"
              type="number"
              min={0}
              max={100}
              value={settings.taxRate}
              onChange={(e) => updateField("taxRate", Number(e.target.value) || 0)}
              className="w-full h-11 px-3 rounded-xl border border-outline-variant/60 bg-[#F5F8F6] text-body-sm"
            />
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-outline-variant/50 bg-[#F9FBFA] cursor-pointer">
            <span>
              <span className="block font-label-md font-bold text-on-surface">
                Cetak struk otomatis
              </span>
              <span className="block text-[12px] text-tertiary">
                Kirim struk ke printer setelah transaksi lunas.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.autoPrint}
              onChange={() => toggle("autoPrint")}
              className="w-5 h-5 accent-[#137A48]"
            />
          </label>
        </section>

        {/* Metode pembayaran */}
        <section className="bg-white rounded-2xl border border-outline-variant/35 p-6 space-y-4">
          <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[20px]">
              payments
            </span>
            Metode Pembayaran Aktif
          </h2>

          <PaymentToggle
            title="Tunai (Cash)"
            desc="Terima pembayaran uang tunai dan hitung kembalian otomatis."
            icon="payments"
            checked={settings.cash}
            onChange={() => toggle("cash")}
          />
          <PaymentToggle
            title="QRIS Dinamis (Midtrans)"
            desc="QR dinamis per transaksi via Midtrans Snap, mendukung semua e-wallet."
            icon="qr_code_2"
            checked={settings.qris}
            onChange={() => toggle("qris")}
          />
          <PaymentToggle
            title="Kartu / EDC"
            desc="Gesek atau tap kartu debit/kredit pada mesin EDC."
            icon="credit_card"
            checked={settings.edc}
            onChange={() => toggle("edc")}
          />

          <div className="pt-2 flex items-center justify-end gap-3">
            {saved && (
              <span className="text-[12px] font-bold text-primary flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px]">
                  check_circle
                </span>
                Tersimpan
              </span>
            )}
            <button
              type="button"
              onClick={simpan}
              disabled={isLoading || updateMutation.isPending}
              className="h-11 px-5 rounded-xl bg-primary text-white hover:bg-[#0D6038] font-label-lg text-label-lg flex items-center gap-2 shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">
                save
              </span>
              {updateMutation.isPending ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

function PaymentToggle({
  title,
  desc,
  icon,
  checked,
  onChange,
}: {
  title: string;
  desc: string;
  icon: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-outline-variant/50 bg-[#F9FBFA] cursor-pointer">
      <span className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-lg bg-[#E8F3EC] text-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-[20px]">{icon}</span>
        </span>
        <span>
          <span className="block font-label-md font-bold text-on-surface">
            {title}
          </span>
          <span className="block text-[12px] text-tertiary">{desc}</span>
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="w-5 h-5 accent-[#137A48]"
      />
    </label>
  );
}
