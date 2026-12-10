export interface CreatePaymentItem {
  productId: string;
  quantity: number;
  price: number;
}

export interface CreatePaymentPayload {
  orderId: string;
  grossAmount: number;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  items?: CreatePaymentItem[];
}

export interface SnapTransaction {
  /** Midtrans order id (format ORDER-...) */
  orderId: string;
  redirectUrl: string;
  token: string;
}

export interface PaymentStatus {
  orderId: string;
  transactionStatus: string;
  fraudStatus?: string;
  midtransTransactionId?: string;
  grossAmount?: number;
  paymentType?: string;
  transactionTime?: string;
  rawNotification?: unknown;
}

export interface SnapResult {
  order_id: string;
  transaction_id: string;
  payment_type: string;
  transaction_status: string;
  fraud_status?: string;
  gross_amount: string;
}

export interface SnapCallbacks {
  onSuccess?: (result: SnapResult) => void;
  onPending?: (result: SnapResult) => void;
  onError?: (result: SnapResult) => void;
  onClose?: () => void;
}

declare global {
  interface Window {
    snap?: {
      pay: (token: string, callbacks?: SnapCallbacks) => void;
    };
  }
}
