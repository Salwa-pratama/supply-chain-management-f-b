from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime


# Health check
class HealthResponse(BaseModel):
    status: str = "healthy"
    service: str = "ml-service"
    version: str = "1.0.0"
    timestamp: datetime = Field(default_factory=datetime.now)
    models_loaded: Dict[str, bool] = {}


# Stock Prediction
class StockPredictionRequest(BaseModel):
    product_id: str
    category: str
    current_stock: int
    min_stock: int
    supplier_id: str
    supplier_reliability: float = Field(ge=0, le=1)
    lead_time_days: int
    days_since_last_order: int
    prediction_horizon_days: int = Field(default=7, ge=1, le=30)


class StockPredictionResponse(BaseModel):
    product_id: str
    predicted_demand: int
    prediction_horizon_days: int
    confidence_score: float = Field(ge=0, le=1)
    recommended_reorder_point: int
    recommended_order_quantity: int
    risk_level: str  # low, medium, high, critical
    generated_at: datetime = Field(default_factory=datetime.now)


class BatchStockPredictionRequest(BaseModel):
    predictions: List[StockPredictionRequest]


class BatchStockPredictionResponse(BaseModel):
    predictions: List[StockPredictionResponse]
    total_products: int
    high_risk_count: int
    critical_risk_count: int


# Supplier Alerts
class SupplierAlertRequest(BaseModel):
    supplier_id: str
    supplier_name: str
    category: str
    current_stock: int
    min_stock: int
    supplier_reliability: float = Field(ge=0, le=1)
    lead_time_days: int
    days_since_last_order: int
    on_time_delivery_rate: float = Field(ge=0, le=1)


class SupplierAlertResponse(BaseModel):
    supplier_id: str
    supplier_name: str
    risk_score: float = Field(ge=0, le=1)
    risk_level: str  # low, medium, high, critical
    alert_type: str  # stockout_risk, delivery_delay, reliability_drop
    recommended_action: str
    estimated_days_to_stockout: Optional[int] = None
    generated_at: datetime = Field(default_factory=datetime.now)


class BatchSupplierAlertRequest(BaseModel):
    alerts: List[SupplierAlertRequest]


class BatchSupplierAlertResponse(BaseModel):
    alerts: List[SupplierAlertResponse]
    total_suppliers: int
    high_risk_count: int
    critical_risk_count: int


# Products
class ProductInfo(BaseModel):
    product_id: str
    name: str
    category: str
    price: float
    current_stock: int
    min_stock: int
    supplier_id: str


class ProductsResponse(BaseModel):
    products: List[ProductInfo]
    total: int


# Training
class TrainRequest(BaseModel):
    n_samples: int = Field(default=2000, ge=100, le=10000)
    retrain: bool = False


class TrainResponse(BaseModel):
    status: str
    message: str
    metrics: Dict[str, Any]
    training_time_seconds: float


# Error responses
class ErrorResponse(BaseModel):
    error: str
    message: str
    details: Optional[Dict[str, Any]] = None
    timestamp: datetime = Field(default_factory=datetime.now)