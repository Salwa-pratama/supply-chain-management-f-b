export interface SupplierItem {
  id: string;
  supplierId: string;
  name: string;
  unit: string;
  price: string | number;
  isAvailable: boolean;
  stockQty?: string | number | null;
  stock?: string | number | null;
  category?: string;
  minOrder?: number | string;
  leadTimeDays?: number | string;
}

export interface SupplierData {
  id: string;
  userId?: string;
  name: string;
  category?: string;
  phone?: string;
  address?: string;
  isActive: boolean;
  email?: string;
  rating?: number | string;
  isVerified?: boolean;
  supplierItems?: SupplierItem[];
  items?: SupplierItem[];
  businessSuppliers?: {
    id: string;
    businessId: string;
    status: string;
    business?: { id: string; name: string };
  }[];
}

export interface CreateSupplierItemPayload {
  name: string;
  unit: string;
  price: number;
  stockQty?: number;
  stock?: number;
  isAvailable?: boolean;
  minOrder?: number;
  leadTimeDays?: number;
  category?: string;
}

export interface UpdateSupplierItemPayload {
  id: string;
  name?: string;
  unit?: string;
  price?: number;
  stockQty?: number;
  isAvailable?: boolean;
}
