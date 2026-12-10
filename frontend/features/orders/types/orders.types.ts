export interface OrderItemIngredient {
  id: string;
  ingredientId: string;
  qtyPerUnit: string | number;
  ingredient?: {
    id: string;
    name: string;
    unit: string;
    stock: string | number;
  } | null;
}

export interface OrderLineItem {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  price: string | number;
  product?: {
    id: string;
    name: string;
    category?: string | null;
    price?: string | number;
    productIngredients?: OrderItemIngredient[];
  };
}

export interface OrderItemData {
  id: string;
  businessId: string;
  createdById?: string | null;
  source: string;
  orderType: string;
  totalAmount: string | number;
  discountAmount?: string | number | null;
  taxAmount?: string | number | null;
  paymentMethod?: string | null;
  paidAmount?: string | number | null;
  changeAmount?: string | number | null;
  status: string;
  createdAt: string;
  orderItems: OrderLineItem[];
  createdBy?: { id: string; name: string } | null;
}

export type OrderStatus =
  | "pending"
  | "paid"
  | "preparing"
  | "completed"
  | "cancelled";

export interface CreateOrderPayload {
  orderType?: string;
  totalAmount: number;
  discountAmount?: number;
  taxAmount?: number;
  paymentMethod?: string;
  paidAmount?: number;
  changeAmount?: number;
  status?: string;
  items: {
    productId: string;
    quantity: number;
    price: number;
  }[];
}

export interface KasirTodayStats {
  totalSales: number;
  transactionCount: number;
  avgTicket: number;
  pendingOrders?: number;
  paymentSplit: {
    qris: number;
    cash: number;
    edc: number;
  };
}
