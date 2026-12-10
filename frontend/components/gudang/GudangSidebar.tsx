"use client";

import AppSidebar from "@/components/layout/AppSidebar";
import { getNameInitials, useActiveUserProfile } from "@/features/auth/hooks/use-auth-user";
import { useMyBusiness } from "@/features/business/hooks/use-business";
import { useInventory } from "@/features/inventory/hooks/use-inventory";
import { usePurchaseOrders } from "@/features/purchase-orders/hooks/use-purchase-orders";

export default function GudangSidebar() {
  const activeUser = useActiveUserProfile();
  const { data: business } = useMyBusiness();
  const { data: inventory = [] } = useInventory();
  const { data: purchaseOrders = [] } = usePurchaseOrders();

  const criticalCount = inventory.filter(
    (item) =>
      item.status === "kritis" ||
      item.status === "menipis" ||
      Number(item.stock) <= Number(item.minStock)
  ).length;

  const qcPendingCount = purchaseOrders.filter(
    (po) => po.status === "shipped" || (po.status === "received" && po.qcStatus !== "passed")
  ).length;

  const assignedBranch =
    business?.assignedBranch ??
    activeUser?.businessMembers?.find((m) => m.branch)?.branch ??
    business?.branches?.find((b) => b.isMain) ??
    business?.branches?.[0] ??
    null;

  const name = activeUser?.name || "Petugas Gudang";
  const title =
    activeUser?.role === "owner" || activeUser?.role === "pemilik"
      ? "Pemilik Bisnis (Mode Gudang)"
      : "Manager Gudang & Logistik";
  const location = assignedBranch?.name || business?.name || "Memuat lokasi cabang...";

  return (
    <AppSidebar
      role="gudang"
      badges={{
        "/gudang/inventaris": criticalCount > 0 ? String(criticalCount) : undefined,
        "/gudang/penerimaan-qc": qcPendingCount > 0 ? `${qcPendingCount} Antre` : undefined,
      }}
      userProfile={{
        name,
        title,
        initials: getNameInitials(name, "GD"),
        location,
      }}
    />
  );
}
