import { apiClient } from "@/lib/api-client";
import {
  CreatePaymentPayload,
  PaymentStatus,
  SnapTransaction,
} from "../types/payment.types";

export async function createPaymentApi(
  payload: CreatePaymentPayload
): Promise<SnapTransaction> {
  return apiClient<SnapTransaction>("/payment/create", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getPaymentStatusApi(
  midtransOrderId: string
): Promise<PaymentStatus> {
  return apiClient<PaymentStatus>(
    `/payment/status/${encodeURIComponent(midtransOrderId)}`
  );
}

export async function getClientKeyApi(): Promise<{ clientKey: string }> {
  return apiClient<{ clientKey: string }>("/payment/client-key");
}
