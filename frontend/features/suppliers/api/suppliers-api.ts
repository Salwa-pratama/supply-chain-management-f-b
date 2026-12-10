import { apiClient } from "@/lib/api-client";
import {
  CreateSupplierItemPayload,
  SupplierData,
  SupplierItem,
  UpdateSupplierItemPayload,
} from "../types/suppliers.types";

function normalizeSupplierItem(item: SupplierItem): SupplierItem {
  const stockVal = Number(item.stockQty ?? item.stock ?? 0);
  return {
    ...item,
    stockQty: stockVal,
    stock: stockVal,
  };
}

export async function fetchSuppliers(): Promise<SupplierData[]> {
  const data = await apiClient<SupplierData[]>("/suppliers");
  return (data || []).map((s) => {
    const normalizedItems = (s.supplierItems || s.items || []).map(normalizeSupplierItem);
    return {
      ...s,
      supplierItems: normalizedItems,
      items: normalizedItems,
    };
  });
}

export async function fetchMySupplierProfile(): Promise<SupplierData> {
  return apiClient<SupplierData>("/suppliers/my-profile");
}

export async function fetchMySupplierCatalog(): Promise<SupplierItem[]> {
  const data = await apiClient<SupplierItem[]>("/suppliers/my-catalog");
  return (data || []).map(normalizeSupplierItem);
}

export async function createSupplierItem(payload: CreateSupplierItemPayload): Promise<SupplierItem> {
  const item = await apiClient<SupplierItem>("/suppliers/items", {
    method: "POST",
    body: JSON.stringify({
      name: payload.name,
      unit: payload.unit,
      price: payload.price,
      stockQty: payload.stockQty ?? payload.stock ?? 0,
      isAvailable: payload.isAvailable ?? true,
    }),
  });
  return normalizeSupplierItem(item);
}

export async function updateSupplierItem(payload: UpdateSupplierItemPayload): Promise<SupplierItem> {
  const { id, ...body } = payload;
  const item = await apiClient<SupplierItem>(`/suppliers/items/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return normalizeSupplierItem(item);
}

export async function deleteSupplierItem(id: string): Promise<SupplierItem> {
  return apiClient<SupplierItem>(`/suppliers/items/${id}`, {
    method: "DELETE",
  });
}

export async function updateMySupplierProfile(payload: {
  name?: string;
  phone?: string;
  address?: string;
  category?: string;
}): Promise<SupplierData> {
  return apiClient<SupplierData>("/suppliers/my-profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
