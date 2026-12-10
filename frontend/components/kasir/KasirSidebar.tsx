"use client";

import AppSidebar from "@/components/layout/AppSidebar";
import { getNameInitials, useActiveUserProfile } from "@/features/auth/hooks/use-auth-user";
import { useMyBusiness } from "@/features/business/hooks/use-business";
import { useKasirStats } from "@/features/orders/hooks/use-orders";

export default function KasirSidebar() {
  const activeUser = useActiveUserProfile();
  const { data: business } = useMyBusiness();
  const { data: stats } = useKasirStats();

  const name = activeUser?.name || "Kasir Outlet";
  const mainBranch =
    business?.branches?.find((b) => b.isMain) ?? business?.branches?.[0] ?? null;
  const pendingOrders = stats?.pendingOrders ?? 0;

  return (
    <AppSidebar
      role="kasir"
      badges={{
        "/kasir": pendingOrders > 0 ? `${pendingOrders} Antre` : undefined,
      }}
      userProfile={{
        name,
        title: "Kasir & POS Operator",
        initials: getNameInitials(name, "KO"),
        location: mainBranch?.name || business?.name || "Gerai Utama",
      }}
    />
  );
}
