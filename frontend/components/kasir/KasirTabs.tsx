"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/kasir", label: "Kasir (POS)", icon: "point_of_sale" },
  { href: "/kasir/riwayat", label: "Riwayat Transaksi", icon: "receipt_long" },
  { href: "/kasir/laporan-harian", label: "Laporan Harian", icon: "bar_chart" },
  { href: "/kasir/pengaturan", label: "Pengaturan", icon: "settings" },
];

export default function KasirTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigasi kasir"
      className="bg-white border-b border-outline-variant/35 px-6 lg:px-8"
    >
      <div className="flex items-center gap-1 overflow-x-auto">
        {TABS.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`h-12 px-4 flex items-center gap-2 text-label-md font-label-md border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? "border-primary text-primary font-bold"
                  : "border-transparent text-tertiary hover:text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {t.icon}
              </span>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
