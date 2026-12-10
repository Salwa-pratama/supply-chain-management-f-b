"use client";

import Link from "next/link";
import NotificationBell from "@/components/notifications/NotificationBell";
import { getNameInitials, useActiveUserProfile } from "@/features/auth/hooks/use-auth-user";
import { useMySupplierProfile } from "@/features/suppliers/hooks/use-suppliers";

export default function PemasokTopbar() {
  const activeUser = useActiveUserProfile();
  const { data: profile } = useMySupplierProfile();

  const supplierName = profile?.name || "Memuat Pemasok...";
  const supplierCategory = profile?.category || "Distributor Bahan Baku F&B";
  const supplierCode = profile?.id ? `SUP-${profile.id.slice(0, 8).toUpperCase()}` : "SUP-...";
  const supplierAddress = profile?.address || "Gudang Mitra Pemasok";
  const isActive = profile?.isActive !== false;

  const picName = activeUser?.name || profile?.name || "Admin Pemasok";
  const initials = getNameInitials(picName, "MP");

  return (
    <header className="sticky top-0 z-30 h-16 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)] px-8 flex items-center justify-between gap-4">
      {/* Search & Merchant Partner Identity */}
      <div className="flex items-center gap-6 min-w-0">
        <div className="relative w-72 hidden md:block">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-tertiary">
            search
          </span>
          <input
            className="w-full h-10 pl-10 pr-4 text-body-sm font-body-sm bg-[#F5F8F6] border border-outline-variant/50 rounded-xl focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-[#7B8794]"
            placeholder="Cari SKU, nama bahan, atau nomor PO..."
            type="text"
          />
        </div>
        <div className="h-6 w-[1px] bg-outline-variant/40 hidden md:block" />
        {/* Mitra Pemasok Info Badge */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-headline-sm text-headline-sm text-on-surface font-bold truncate">
                {supplierName}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                  isActive
                    ? "bg-[#E8F3EC] text-primary border-primary/20"
                    : "bg-[#FDF2F2] text-error border-error/20"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isActive ? "bg-primary animate-pulse" : "bg-error"
                  }`}
                />{" "}
                {isActive ? "Menerima Pesanan" : "Nonaktif"}
              </span>
            </div>
            <span className="text-body-sm text-tertiary font-body-sm text-[12px] truncate">
              {supplierCategory} • ID: <span className="font-mono">{supplierCode}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Trailing Action Cluster */}
      <div className="flex items-center gap-3 shrink-0">
        <Link
          href="/pemasok/profil"
          className="hidden sm:flex items-center gap-2 h-10 px-3.5 rounded-xl border border-outline-variant/50 bg-white text-on-surface hover:bg-[#E8F3EC]/50 font-label-md text-label-md transition-colors max-w-[260px]"
          title={supplierAddress}
        >
          <span className="material-symbols-outlined text-[18px] text-primary shrink-0">warehouse</span>
          <span className="truncate">{supplierAddress}</span>
        </Link>

        {/* Notification Bell */}
        <NotificationBell
          title="Notifikasi Baru"
          viewAllHref="/pemasok/notifikasi"
          buttonClassName="relative w-10 h-10 rounded-xl border border-outline-variant/50 flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-[#E8F3EC] transition-colors"
        />

        <div className="h-6 w-[1px] bg-outline-variant/40" />

        {/* Profile Avatar & Meta */}
        <Link href="/pemasok/profil" className="flex items-center gap-3 pl-1 cursor-pointer group">
          <div className="w-10 h-10 rounded-xl bg-secondary-container border border-primary/20 flex items-center justify-center font-bold text-primary text-sm group-hover:scale-105 transition-transform shadow-sm">
            {initials}
          </div>
          <div className="hidden xl:flex flex-col text-left">
            <span className="text-label-md font-label-md text-on-surface">{picName}</span>
            <span className="text-[11px] text-tertiary">Mitra Pemasok Resmi</span>
          </div>
        </Link>
      </div>
    </header>
  );
}
