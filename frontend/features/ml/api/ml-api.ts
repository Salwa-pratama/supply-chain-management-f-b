import { apiClient } from "@/lib/api-client";
import {
  PredictionResponse,
  SupplierAlertsResponse,
  MLHealthResponse,
  MLProduct,
  MLTrainResponse,
} from "../types/ml.types";

export async function getStockPredictionsApi(
  horizonDays: number = 30
): Promise<PredictionResponse> {
  return apiClient<PredictionResponse>(
    `/ml/stock-prediction?horizon=${horizonDays}`
  );
}

export async function getSupplierAlertsApi(): Promise<SupplierAlertsResponse> {
  return apiClient<SupplierAlertsResponse>("/ml/supplier-alerts");
}

export async function getMLProductsApi(): Promise<{ products: MLProduct[] }> {
  return apiClient<{ products: MLProduct[] }>("/ml/products");
}

export async function getMLHealthApi(): Promise<MLHealthResponse> {
  return apiClient<MLHealthResponse>("/ml/health");
}

export async function triggerMLTrainingApi(nSamples = 2000): Promise<MLTrainResponse> {
  return apiClient<MLTrainResponse>("/ml/train", {
    method: "POST",
    body: JSON.stringify({ nSamples }),
  });
}

export async function regenerateMLDataApi(): Promise<MLTrainResponse> {
  // Backend retrains with synthetic data; regenerate == train ulang.
  return apiClient<MLTrainResponse>("/ml/train", {
    method: "POST",
    body: JSON.stringify({ nSamples: 3000 }),
  });
}