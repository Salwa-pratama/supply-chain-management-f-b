"use client";

import AppSidebar from "@/components/layout/AppSidebar";
import { getNameInitials, useActiveUserProfile } from "@/features/auth/hooks/use-auth-user";
import { useMyBusiness } from "@/features/business/hooks/use-business";
import { useInventory } from "@/features/inventory/hooks/use-inventory";

export default function PemilikSidebar() {
  const activeUser = useActiveUserProfile();
  const { data: business } = useMyBusiness();
  const { data: inventory = [] } = useInventory();

  const criticalCount = inventory.filter(
    (item) =>
      item.status === "kritis" ||
      item.status === "menipis" ||
      Number(item.stock) <= Number(item.minStock)
  ).length;

  const name = activeUser?.name || "Pemilik Bisnis";
  const mainBranch =
    business?.branches?.find((b) => b.isMain) ?? business?.branches?.[0] ?? null;

  return (
    <AppSidebar
      role="pemilik"
      badges={{
        "/pemilik/inventaris": criticalCount > 0 ? String(criticalCount) : undefined,
      }}
      userProfile={{
        name,
        title: "Pemilik Bisnis & F&B Owner",
        initials: getNameInitials(name, "PB"),
        location: mainBranch?.name || business?.name || "Gerai Utama",
      }}
    />
  );
}
