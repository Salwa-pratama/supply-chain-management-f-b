"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getStockPredictionsApi,
  getSupplierAlertsApi,
  getMLProductsApi,
  getMLHealthApi,
  triggerMLTrainingApi,
  regenerateMLDataApi,
} from "../api/ml-api";
import {
  PredictionResponse,
  SupplierAlertsResponse,
  MLHealthResponse,
  MLProduct,
} from "../types/ml.types";
import { ApiError } from "@/lib/api-client";

export function useStockPredictions(horizonDays: number = 30) {
  return useQuery<PredictionResponse, ApiError>({
    queryKey: ["ml", "predictions", horizonDays],
    queryFn: () => getStockPredictionsApi(horizonDays),
    staleTime: 5 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
  });
}

export function useSupplierAlerts() {
  return useQuery<SupplierAlertsResponse, ApiError>({
    queryKey: ["ml", "supplier-alerts"],
    queryFn: getSupplierAlertsApi,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 15 * 60 * 1000,
  });
}

export function useMLProducts() {
  return useQuery<{ products: MLProduct[] }, ApiError>({
    queryKey: ["ml", "products"],
    queryFn: getMLProductsApi,
    staleTime: 10 * 60 * 1000,
  });
}

export function useMLHealth() {
  return useQuery<MLHealthResponse, ApiError>({
    queryKey: ["ml", "health"],
    queryFn: getMLHealthApi,
    staleTime: 30 * 1000,
  });
}

export function useTriggerMLTraining() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => triggerMLTrainingApi(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ml", "predictions"] });
      queryClient.invalidateQueries({ queryKey: ["ml", "health"] });
    },
  });
}

export function useRegenerateMLData() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: regenerateMLDataApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ml", "predictions"] });
      queryClient.invalidateQueries({ queryKey: ["ml", "products"] });
      queryClient.invalidateQueries({ queryKey: ["ml", "health"] });
    },
  });
}