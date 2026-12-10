from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime

class PredictionRequest(BaseModel):
    business_id: str = Field(..., description="Business UUID")
    product_ids: Optional[List[str]] = Field(None, description="Specific product IDs to predict (None = all)")
    horizon_days: int = Field(30, ge=1, le=90, description="Prediction horizon in days")
    include_supplier_alert: bool = Field(True, description="Include supplier risk alerts")

class DailyForecastItem(BaseModel):
    date: str
    predicted_qty: float

class ProductPrediction(BaseModel):
    product_id: str
    product_name: str
    category: str
    daily_forecast: List[DailyForecastItem]
    total_predicted: float
    current_stock: float
    min_stock: float
    days_until_stockout: float
    recommended_po_qty: float
    confidence: float

class SupplierAlert(BaseModel):
    supplier_id: str
    supplier_name: str
    supplier_category: str
    items_at_risk: List[str]
    risk_level: str
    reliability: float
    lead_time_days: int

class PredictionResponse(BaseModel):
    predictions: List[ProductPrediction]
    supplier_alerts: List[SupplierAlert]
    generated_at: datetime
    horizon_days: int

class HealthResponse(BaseModel):
    status: str
    models_loaded: int
    version: str

class TrainingResponse(BaseModel):
    status: str
    products_trained: int
    results: dict
    trained_at: datetime