"use client";

import AppSidebar from "@/components/layout/AppSidebar";
import { getNameInitials, useActiveUserProfile } from "@/features/auth/hooks/use-auth-user";
import { usePurchaseOrders } from "@/features/purchase-orders/hooks/use-purchase-orders";
import { useMySupplierProfile } from "@/features/suppliers/hooks/use-suppliers";

export default function PemasokSidebar() {
  const activeUser = useActiveUserProfile();
  const { data: profile } = useMySupplierProfile();
  const { data: purchaseOrders = [] } = usePurchaseOrders();

  const newPoCount = purchaseOrders.filter(
    (po) => po.status === "sent" || po.status === "draft"
  ).length;

  const shippedCount = purchaseOrders.filter((po) => po.status === "shipped").length;

  const name = activeUser?.name || profile?.name || "Mitra Pemasok";

  return (
    <AppSidebar
      role="pemasok"
      badges={{
        "/pemasok/pesanan-po": newPoCount > 0 ? `${newPoCount} Baru` : undefined,
        "/pemasok/pengiriman": shippedCount > 0 ? `${shippedCount} Jalan` : undefined,
      }}
      userProfile={{
        name,
        title: "Mitra Pemasok B2B",
        initials: getNameInitials(name, "MP"),
        location: profile?.name || "Portal Pemasok",
      }}
    />
  );
}
