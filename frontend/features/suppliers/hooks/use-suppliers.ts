import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createSupplierItem,
  deleteSupplierItem,
  fetchMySupplierCatalog,
  fetchMySupplierProfile,
  fetchSuppliers,
  updateMySupplierProfile,
  updateSupplierItem,
} from "../api/suppliers-api";
import {
  CreateSupplierItemPayload,
  SupplierData,
  SupplierItem,
  UpdateSupplierItemPayload,
} from "../types/suppliers.types";
import { ApiError } from "@/lib/api-client";

export function useSuppliers() {
  return useQuery<SupplierData[], ApiError>({
    queryKey: ["suppliers"],
    queryFn: fetchSuppliers,
    refetchInterval: 15 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useMySupplierProfile() {
  return useQuery<SupplierData, ApiError>({
    queryKey: ["supplier", "my-profile"],
    queryFn: fetchMySupplierProfile,
  });
}

export function useMySupplierCatalog() {
  return useQuery<SupplierItem[], ApiError>({
    queryKey: ["supplier", "my-catalog"],
    queryFn: fetchMySupplierCatalog,
    refetchInterval: 15 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useCreateSupplierItem() {
  const queryClient = useQueryClient();
  return useMutation<SupplierItem, ApiError, CreateSupplierItemPayload>({
    mutationFn: (payload) => createSupplierItem(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier", "my-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useUpdateSupplierItem() {
  const queryClient = useQueryClient();
  return useMutation<SupplierItem, ApiError, UpdateSupplierItemPayload>({
    mutationFn: (payload) => updateSupplierItem(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier", "my-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useDeleteSupplierItem() {
  const queryClient = useQueryClient();
  return useMutation<SupplierItem, ApiError, string>({
    mutationFn: (id) => deleteSupplierItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier", "my-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useUpdateSupplierProfile() {
  const queryClient = useQueryClient();
  return useMutation<SupplierData, ApiError, { name?: string; phone?: string; address?: string; category?: string }>({
    mutationFn: (payload) => updateMySupplierProfile(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier", "my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}
