"use client";

import Link from "next/link";
import { useMyBusiness } from "@/features/business/hooks/use-business";
import { useActiveUserProfile } from "@/features/auth/hooks/use-auth-user";

export default function GudangHeader({ onQuickPO }: { onQuickPO: () => void }) {
  const activeUser = useActiveUserProfile();
  const { data: business } = useMyBusiness();

  const branchName =
    business?.assignedBranch?.name ||
    activeUser?.businessMembers?.find((m) => m.branch)?.branch?.name ||
    business?.branches?.find((b) => b.isMain)?.name ||
    business?.name ||
    "Gudang Utama";

  return (
    <header className="sticky top-0 right-0 w-full px-6 h-16 flex items-center justify-between z-30 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant/35 shadow-[0_4px_20px_-2px_rgba(23,32,51,0.04)]">
      {/* Search and Navigation Links */}
      <div className="flex items-center gap-6">
        <div className="relative w-64 md:w-80">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-outline text-[18px]">
            search
          </span>
          <input
            className="w-full bg-[#FFFFFF] border border-[#94B9A9]/60 rounded-xl pl-10 pr-4 py-1.5 text-body-md font-body-md focus:border-primary-container focus:ring-2 focus:ring-[#137A48]/15 outline-none placeholder:text-[#7B8794]"
            placeholder="Cari SKU, bahan baku, atau PO..."
            type="text"
          />
        </div>
        <div className="hidden lg:flex items-center gap-4 text-label-lg font-label-lg">
          <Link className="text-on-surface-variant hover:text-on-surface transition-colors" href="/gudang/distribusi">
            Distribusi Cabang
          </Link>
          <Link className="text-on-surface-variant hover:text-on-surface transition-colors" href="/gudang/laporan">
            Rekap Mutasi
          </Link>
          <Link className="text-primary font-semibold border-b-2 border-primary pb-1" href="/gudang/inventaris">
            Status Stok
          </Link>
        </div>
      </div>
      {/* Trailing Actions */}
      <div className="flex items-center gap-3">
        {/* Store Switcher */}
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#94B9A9]/60 bg-white text-body-sm font-label-md">
          <span className="material-symbols-outlined text-[16px] text-primary">storefront</span>
          <span className="font-medium text-on-surface truncate max-w-[200px]">{branchName}</span>
        </div>
        {/* Primary Action CTA */}
        <button
          type="button"
          className="bg-primary-container hover:bg-[#0D6038] text-white px-4 py-2 rounded-xl text-label-md font-label-md font-semibold flex items-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
          onClick={onQuickPO}
        >
          <span className="material-symbols-outlined text-[18px]">add_shopping_cart</span>
          <span>Pesan Bahan Baku</span>
        </button>
      </div>
    </header>
  );
}
