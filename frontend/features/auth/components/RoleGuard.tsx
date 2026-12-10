"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthUser } from "../hooks/use-auth-user";
import {
  getStoredRole,
  getStoredToken,
  clearAuthSession,
} from "../utils/auth-storage";
import { getHomeRouteForRole } from "../utils/role-routes";

interface RoleGuardProps {
  allowedRoles: string[];
  children: React.ReactNode;
}

const subscribeNoop = () => () => {};

export default function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const pathname = usePathname();

  const normalizedAllowedRoles = useMemo(
    () => allowedRoles.map((r) => r.toLowerCase().trim()),
    [allowedRoles]
  );

  const hasStoredAccess = useSyncExternalStore(
    subscribeNoop,
    () => {
      const token = getStoredToken();
      const storedRole = getStoredRole();
      return Boolean(token && storedRole && normalizedAllowedRoles.includes(storedRole));
    },
    () => false
  );

  // Verifikasi query profil terkini dari backend
  const { data: user, isError } = useAuthUser();

  useEffect(() => {
    const token = getStoredToken();
    const storedRole = getStoredRole();

    if (!token) {
      router.replace(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
      return;
    }

    if (storedRole && !normalizedAllowedRoles.includes(storedRole)) {
      router.replace(getHomeRouteForRole(storedRole));
    }
  }, [pathname, router, normalizedAllowedRoles]);

  useEffect(() => {
    if (isError) {
      clearAuthSession();
      router.replace(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
      return;
    }

    if (user) {
      const activeRole = (user.role || "").toLowerCase().trim();
      if (!normalizedAllowedRoles.includes(activeRole)) {
        router.replace(getHomeRouteForRole(activeRole));
      }
    }
  }, [user, isError, pathname, router, normalizedAllowedRoles]);

  const activeRole = (user?.role || "").toLowerCase().trim();
  const isAuthorized =
    !isError && (user ? normalizedAllowedRoles.includes(activeRole) : hasStoredAccess);

  if (!isAuthorized) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-surface-container-lowest gap-3">
        <div className="w-10 h-10 border-4 border-[#137A48]/20 border-t-[#137A48] rounded-full animate-spin" />
        <p className="font-label-md text-label-md text-[#7B8794]">
          Memverifikasi hak akses...
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

