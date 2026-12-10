"use client";

import AppSidebar from "@/components/layout/AppSidebar";
import { getNameInitials, useActiveUserProfile } from "@/features/auth/hooks/use-auth-user";

export default function AdminSidebar() {
  const activeUser = useActiveUserProfile();
  const name = activeUser?.name || "Super Admin";

  return (
    <AppSidebar
      role="admin"
      userProfile={{
        name,
        title: "Super Admin Ekosistem",
        initials: getNameInitials(name, "SA"),
        location: "Kantor Pusat SCM",
      }}
    />
  );
}
