export type RiskLevel = 'critical' | 'high' | 'medium' | 'low';

export interface StockPredictionRow {
  product_id: string;
  product_name: string;
  category: string;
  unit: string;
  current_stock: number;
  min_stock: number;
  total_predicted: number;
  prediction_horizon_days: number;
  recommended_reorder_point: number;
  recommended_po_qty: number;
  confidence: number;
  risk_level: RiskLevel | string;
  preferred_supplier_id?: string | null;
  preferred_supplier_name?: string | null;
  avg_daily_usage?: number;
  days_to_stockout?: number;
}

export interface SupplierAlertRow {
  supplier_id: string;
  supplier_name: string;
  category: string;
  risk_score: number;
  risk_level: RiskLevel | string;
  alert_type: string;
  recommended_action: string;
  estimated_days_to_stockout?: number;
}

export interface PredictionResponse {
  predictions: StockPredictionRow[];
  supplier_alerts: SupplierAlertRow[];
  total_products: number;
  high_risk_count: number;
  critical_risk_count: number;
  generated_at: string;
  horizon_days: number;
}

export interface SupplierAlertsResponse {
  alerts: SupplierAlertRow[];
}

export interface MLHealthResponse {
  status: string;
  models_loaded: Record<string, boolean> | number;
}

export interface MLProduct {
  productId?: string;
  productName?: string;
  category?: string;
  [key: string]: unknown;
}

export interface MLTrainResponse {
  status: string;
  message?: string;
  training_time_seconds?: number;
  metrics?: Record<string, unknown>;
}