"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiError } from "@/lib/api-client";

export interface KasirSettingsData {
  id: string;
  businessId: string;
  branchId: string | null;
  receiptHeader: string | null;
  receiptFooter: string | null;
  autoPrintReceipt: boolean;
  printerName: string | null;
  enableCash: boolean;
  enableQris: boolean;
  enableEdc: boolean;
  qrisMerchantId: string | null;
  edcMerchantId: string | null;
  currency: string;
  locale: string;
  timezone: string;
  defaultOrderType: "dine-in" | "takeaway" | "delivery" | string;
  requireCustomer: boolean;
  autoAssignTable: boolean;
}

export interface UpdateKasirSettingsPayload {
  receiptHeader?: string;
  receiptFooter?: string;
  autoPrintReceipt?: boolean;
  printerName?: string;
  enableCash?: boolean;
  enableQris?: boolean;
  enableEdc?: boolean;
  qrisMerchantId?: string;
  edcMerchantId?: string;
  defaultOrderType?: "dine-in" | "takeaway" | "delivery";
  requireCustomer?: boolean;
  autoAssignTable?: boolean;
}

export function getKasirSettingsApi(branchId?: string): Promise<KasirSettingsData> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  return apiClient<KasirSettingsData>(`/kasir/settings${qs}`);
}

export function updateKasirSettingsApi(
  payload: UpdateKasirSettingsPayload,
  branchId?: string
): Promise<KasirSettingsData> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  return apiClient<KasirSettingsData>(`/kasir/settings${qs}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function useKasirSettings(branchId?: string) {
  return useQuery<KasirSettingsData, ApiError>({
    queryKey: ["kasir-settings", branchId ?? "default"],
    queryFn: () => getKasirSettingsApi(branchId),
    staleTime: 60 * 1000,
  });
}

export function useUpdateKasirSettings(branchId?: string) {
  const queryClient = useQueryClient();
  return useMutation<KasirSettingsData, ApiError, UpdateKasirSettingsPayload>({
    mutationFn: (payload) => updateKasirSettingsApi(payload, branchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kasir-settings"] });
    },
  });
}
