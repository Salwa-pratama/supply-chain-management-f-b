"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createPaymentApi,
  getClientKeyApi,
  getPaymentStatusApi,
} from "../api/payment-api";
import {
  CreatePaymentPayload,
  PaymentStatus,
  SnapTransaction,
} from "../types/payment.types";
import { ApiError } from "@/lib/api-client";

export function useCreatePayment(options?: {
  onSuccess?: (data: SnapTransaction) => void;
  onError?: (err: ApiError) => void;
}) {
  return useMutation<SnapTransaction, ApiError, CreatePaymentPayload>({
    mutationFn: createPaymentApi,
    onSuccess: (data) => options?.onSuccess?.(data),
    onError: (err) => options?.onError?.(err),
  });
}

/**
 * Poll status pembayaran Midtrans. Nonaktif bila `midtransOrderId` kosong.
 * `refetchInterval` dihentikan otomatis ketika status final tercapai.
 */
export function usePaymentStatus(
  midtransOrderId: string | null,
  opts?: { enabled?: boolean; intervalMs?: number }
) {
  return useQuery<PaymentStatus, ApiError>({
    queryKey: ["payment", "status", midtransOrderId],
    queryFn: () => getPaymentStatusApi(midtransOrderId as string),
    enabled: Boolean(midtransOrderId) && (opts?.enabled ?? true),
    refetchInterval: (query) => {
      const status = query.state.data?.transactionStatus;
      const final = ["settlement", "capture", "deny", "cancel", "expire"];
      if (status && final.includes(status)) return false;
      return opts?.intervalMs ?? 3000;
    },
    refetchIntervalInBackground: true,
    retry: 2,
  });
}

export function useClientKey() {
  return useQuery<{ clientKey: string }, ApiError>({
    queryKey: ["payment", "client-key"],
    queryFn: getClientKeyApi,
    staleTime: 60 * 60 * 1000,
  });
}

export function useInvalidatePayment() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: ["payment", "status"] });
}
