from flask import Blueprint, request, jsonify, current_app
from functools import wraps
import pandas as pd
import numpy as np
from datetime import datetime
import os
import time

from config import config
from models.predictor import StockPredictor, SupplierAlertModel, train_models
from api.schemas import (
    HealthResponse, StockPredictionRequest, StockPredictionResponse,
    BatchStockPredictionRequest, BatchStockPredictionResponse,
    SupplierAlertRequest, SupplierAlertResponse,
    BatchSupplierAlertRequest, BatchSupplierAlertResponse,
    ProductsResponse, ProductInfo, TrainRequest, TrainResponse,
    ErrorResponse
)

api_bp = Blueprint("api", __name__, url_prefix="/api/v1/ml")

# Global model instances
stock_predictor = None
supplier_alert_model = None
products_df = None


def require_api_key(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        api_key = request.headers.get("X-API-Key") or request.args.get("api_key")
        if api_key != config.API_KEY:
            return jsonify(ErrorResponse(
                error="Unauthorized",
                message="Invalid or missing API key"
            ).model_dump()), 401
        return f(*args, **kwargs)
    return decorated_function


def load_models():
    """Load trained models and product data."""
    global stock_predictor, supplier_alert_model, products_df
    
    try:
        stock_predictor = StockPredictor()
        stock_predictor.load()
    except Exception as e:
        current_app.logger.warning(f"Could not load stock predictor: {e}")
        stock_predictor = None
    
    try:
        supplier_alert_model = SupplierAlertModel()
        supplier_alert_model.load()
    except Exception as e:
        current_app.logger.warning(f"Could not load supplier alert model: {e}")
        supplier_alert_model = None

    # Auto-train bila model belum ada (first run / fresh container)
    if stock_predictor is None or supplier_alert_model is None:
        current_app.logger.warning("Model belum tersedia, melatih model baru...")
        try:
            train_models()
            stock_predictor = StockPredictor()
            stock_predictor.load()
            supplier_alert_model = SupplierAlertModel()
            supplier_alert_model.load()
            current_app.logger.info("Model berhasil dilatih dan dimuat.")
        except Exception as e:
            current_app.logger.error(f"Auto-train gagal: {e}")
    
    # Load product data
    try:
        product_path = os.path.join(config.DATA_DIR, "products.csv")
        if os.path.exists(product_path):
            products_df = pd.read_csv(product_path)
        else:
            # Fallback: turunkan daftar produk dari data penjualan historis + supplier stock
            sales_path = os.path.join(config.DATA_DIR, "sample_sales.csv")
            supplier_path = os.path.join(config.DATA_DIR, "supplier_stock.csv")
            if os.path.exists(sales_path):
                sales_df = pd.read_csv(sales_path)
                sup_df = pd.read_csv(supplier_path) if os.path.exists(supplier_path) else pd.DataFrame()
                grouped = sales_df.groupby("product_id", as_index=False).first()
                product_rows = []
                for idx, row in grouped.iterrows():
                    sup_id = "sup_default"
                    cur_stock = int(max(10, 80 - (idx * 3) % 60))
                    min_stock = 20
                    if not sup_df.empty:
                        sup_row = sup_df.iloc[idx % len(sup_df)]
                        sup_id = str(sup_row.get("supplier_id", "sup_default"))
                        cur_stock = int(sup_row.get("current_stock", cur_stock))
                        min_stock = int(sup_row.get("min_stock", min_stock))
                    product_rows.append({
                        "product_id": row["product_id"],
                        "name": row["product_name"],
                        "category": row["category"],
                        "price": float(row["unit_price"]),
                        "current_stock": cur_stock,
                        "min_stock": min_stock,
                        "supplier_id": sup_id,
                    })
                products_df = pd.DataFrame(product_rows)
            else:
                products_df = pd.DataFrame()
    except Exception as e:
        current_app.logger.warning(f"Could not load products: {e}")
        products_df = pd.DataFrame()


def compute_stock_risk(current_stock: float, min_stock: float) -> float:
    """Risk score 0..1; stok di bawah minimum selalu minimal 'high'."""
    safe_min = max(min_stock, 1)
    stock_ratio = current_stock / safe_min
    risk_score = max(0.0, 1.0 - stock_ratio)
    if stock_ratio <= 1.0:
        # Di bawah / sama dengan batas minimum: naikkan minimal ke 0.6 (high)
        risk_score = max(risk_score, 0.6 + 0.35 * max(0.0, 1.0 - stock_ratio))
    return min(1.0, risk_score)


def get_risk_level(score: float) -> str:
    """Convert risk score to risk level."""
    if score >= 0.8:
        return "critical"
    elif score >= 0.6:
        return "high"
    elif score >= 0.3:
        return "medium"
    return "low"


def calculate_reorder_point(daily_demand: float, lead_time: int, safety_factor: float = 1.5) -> int:
    """Calculate recommended reorder point based on daily demand and lead time."""
    return max(0, int(round(daily_demand * lead_time * safety_factor)))


def calculate_order_quantity(daily_demand: float, current_stock: int, min_stock: int, horizon: int) -> int:
    """Calculate recommended order quantity for the prediction horizon."""
    needed = daily_demand * horizon + min_stock - current_stock
    return max(0, int(round(needed)))


def build_supplier_alert_details(
    alert_df: pd.DataFrame,
    current_stock: int,
    min_stock: int,
    supplier_reliability: float,
    on_time_delivery_rate: float,
    risk_score: float,
) -> tuple[float, str, str, str, int | None]:
    """Compute unified supplier risk score, alert type, action, and days to stockout."""
    safe_min = max(min_stock, 1)
    stock_ratio = current_stock / safe_min
    merged_risk = round(max(float(risk_score), compute_stock_risk(current_stock, min_stock)), 4)
    risk_level = get_risk_level(merged_risk)

    daily_demand = max(1.0, min_stock * 0.2)
    if stock_predictor is not None and stock_predictor.is_trained:
        try:
            daily_demand = max(0.5, float(stock_predictor.predict(alert_df)[0]))
        except Exception:
            pass

    if current_stock <= 0 or stock_ratio < 0.25:
        alert_type = "stockout_risk"
        action = "URGENT: Place immediate reorder. Stock critically low."
        days_to_stockout = 0 if current_stock <= 0 else max(1, int(round(current_stock / daily_demand)))
    elif stock_ratio <= 1.0:
        alert_type = "stockout_risk"
        action = "Place reorder soon. Stock at or below minimum threshold."
        days_to_stockout = max(1, int(round(current_stock / daily_demand)))
    elif supplier_reliability < 0.8:
        alert_type = "reliability_drop"
        action = "Review supplier performance. Consider backup supplier."
        days_to_stockout = None
    elif on_time_delivery_rate < 0.8:
        alert_type = "delivery_delay"
        action = "Monitor delivery times. Contact supplier for status."
        days_to_stockout = None
    else:
        alert_type = "low_risk"
        action = "No immediate action required."
        days_to_stockout = None

    return merged_risk, risk_level, alert_type, action, days_to_stockout


@api_bp.route("/health", methods=["GET"])
def health_check():
    """Health check endpoint."""
    models_loaded = {
        "stock_predictor": stock_predictor is not None and stock_predictor.is_trained,
        "supplier_alert": supplier_alert_model is not None and supplier_alert_model.is_trained
    }
    return jsonify(HealthResponse(models_loaded=models_loaded).model_dump())


@api_bp.route("/predict", methods=["POST"])
@require_api_key
def predict_stock():
    """Predict stock demand for a single product."""
    try:
        data = StockPredictionRequest(**request.get_json())
    except Exception as e:
        return jsonify(ErrorResponse(
            error="ValidationError",
            message=str(e)
        ).model_dump()), 400
    
    if stock_predictor is None or not stock_predictor.is_trained:
        return jsonify(ErrorResponse(
            error="ModelNotReady",
            message="Stock prediction model not trained. Please train the model first."
        ).model_dump()), 503
    
    # Create DataFrame for prediction
    pred_df = pd.DataFrame([{
        "date": datetime.now().strftime("%Y-%m-%d"),
        "day_of_week": datetime.now().weekday(),
        "month": datetime.now().month,
        "category": data.category,
        "supplier_id": data.supplier_id,
        "current_stock": data.current_stock,
        "min_stock": data.min_stock,
        "supplier_reliability": data.supplier_reliability,
        "lead_time_days": data.lead_time_days,
        "days_since_last_order": data.days_since_last_order,
        "demand": 0,  # dummy
        "on_time_delivery": 1,  # dummy
    }])
    
    try:
        daily_preds, confs = stock_predictor.predict_with_confidence(pred_df)
        daily_demand = float(daily_preds[0])
        confidence = float(confs[0])
    except Exception as e:
        return jsonify(ErrorResponse(
            error="PredictionError",
            message=f"Failed to make prediction: {str(e)}"
        ).model_dump()), 500
    
    predicted_demand = max(1, int(round(daily_demand * data.prediction_horizon_days)))

    # Calculate risk level based on stock ratio
    risk_score = compute_stock_risk(data.current_stock, data.min_stock)
    risk_level = get_risk_level(risk_score)
    
    # Calculate recommendations
    reorder_point = calculate_reorder_point(daily_demand, data.lead_time_days)
    order_qty = calculate_order_quantity(daily_demand, data.current_stock, data.min_stock, data.prediction_horizon_days)
    
    response = StockPredictionResponse(
        product_id=data.product_id,
        predicted_demand=predicted_demand,
        prediction_horizon_days=data.prediction_horizon_days,
        confidence_score=confidence,
        recommended_reorder_point=reorder_point,
        recommended_order_quantity=order_qty,
        risk_level=risk_level
    )
    
    return jsonify(response.model_dump())


@api_bp.route("/predict/batch", methods=["POST"])
@require_api_key
def predict_stock_batch():
    """Predict stock demand for multiple products."""
    try:
        data = BatchStockPredictionRequest(**request.get_json())
    except Exception as e:
        return jsonify(ErrorResponse(
            error="ValidationError",
            message=str(e)
        ).model_dump()), 400
    
    if stock_predictor is None or not stock_predictor.is_trained:
        return jsonify(ErrorResponse(
            error="ModelNotReady",
            message="Stock prediction model not trained. Please train the model first."
        ).model_dump()), 503
    
    predictions = []
    high_risk = 0
    critical_risk = 0
    
    for req in data.predictions:
        pred_df = pd.DataFrame([{
            "date": datetime.now().strftime("%Y-%m-%d"),
            "day_of_week": datetime.now().weekday(),
            "month": datetime.now().month,
            "category": req.category,
            "supplier_id": req.supplier_id,
            "current_stock": req.current_stock,
            "min_stock": req.min_stock,
            "supplier_reliability": req.supplier_reliability,
            "lead_time_days": req.lead_time_days,
            "days_since_last_order": req.days_since_last_order,
            "demand": 0,
            "on_time_delivery": 1,
        }])
        
        try:
            daily_preds, confs = stock_predictor.predict_with_confidence(pred_df)
            daily_demand = float(daily_preds[0])
            confidence = float(confs[0])
        except Exception:
            daily_demand = max(1.0, float(req.min_stock or 5))
            confidence = 0.65

        predicted_demand = max(1, int(round(daily_demand * req.prediction_horizon_days)))
        
        risk_score = compute_stock_risk(req.current_stock, req.min_stock)
        risk_level = get_risk_level(risk_score)
        
        if risk_level == "high":
            high_risk += 1
        elif risk_level == "critical":
            critical_risk += 1
        
        reorder_point = calculate_reorder_point(daily_demand, req.lead_time_days)
        order_qty = calculate_order_quantity(daily_demand, req.current_stock, req.min_stock, req.prediction_horizon_days)
        
        predictions.append(StockPredictionResponse(
            product_id=req.product_id,
            predicted_demand=predicted_demand,
            prediction_horizon_days=req.prediction_horizon_days,
            confidence_score=confidence,
            recommended_reorder_point=reorder_point,
            recommended_order_quantity=order_qty,
            risk_level=risk_level
        ))
    
    response = BatchStockPredictionResponse(
        predictions=predictions,
        total_products=len(predictions),
        high_risk_count=high_risk,
        critical_risk_count=critical_risk
    )
    
    return jsonify(response.model_dump())


@api_bp.route("/supplier-alerts", methods=["POST"])
@require_api_key
def supplier_alerts():
    """Get supplier risk alerts for a single supplier."""
    try:
        data = SupplierAlertRequest(**request.get_json())
    except Exception as e:
        return jsonify(ErrorResponse(
            error="ValidationError",
            message=str(e)
        ).model_dump()), 400
    
    if supplier_alert_model is None or not supplier_alert_model.is_trained:
        return jsonify(ErrorResponse(
            error="ModelNotReady",
            message="Supplier alert model not trained. Please train the model first."
        ).model_dump()), 503
    
    # Create DataFrame for prediction
    alert_df = pd.DataFrame([{
        "date": datetime.now().strftime("%Y-%m-%d"),
        "day_of_week": datetime.now().weekday(),
        "month": datetime.now().month,
        "category": data.category,
        "supplier_id": data.supplier_id,
        "current_stock": data.current_stock,
        "min_stock": data.min_stock,
        "supplier_reliability": data.supplier_reliability,
        "lead_time_days": data.lead_time_days,
        "days_since_last_order": data.days_since_last_order,
        "on_time_delivery": int(data.on_time_delivery_rate > 0.5),
        "demand": 0,
        "stockout": 0,
    }])
    
    try:
        model_risk_score = float(supplier_alert_model.predict_risk(alert_df)[0])
    except Exception as e:
        return jsonify(ErrorResponse(
            error="PredictionError",
            message=f"Failed to make prediction: {str(e)}"
        ).model_dump()), 500

    risk_score, risk_level, alert_type, action, days_to_stockout = build_supplier_alert_details(
        alert_df=alert_df,
        current_stock=data.current_stock,
        min_stock=data.min_stock,
        supplier_reliability=data.supplier_reliability,
        on_time_delivery_rate=data.on_time_delivery_rate,
        risk_score=model_risk_score,
    )
    
    response = SupplierAlertResponse(
        supplier_id=data.supplier_id,
        supplier_name=data.supplier_name,
        risk_score=risk_score,
        risk_level=risk_level,
        alert_type=alert_type,
        recommended_action=action,
        estimated_days_to_stockout=days_to_stockout
    )
    
    return jsonify(response.model_dump())


@api_bp.route("/supplier-alerts/batch", methods=["POST"])
@require_api_key
def supplier_alerts_batch():
    """Get supplier risk alerts for multiple suppliers."""
    try:
        data = BatchSupplierAlertRequest(**request.get_json())
    except Exception as e:
        return jsonify(ErrorResponse(
            error="ValidationError",
            message=str(e)
        ).model_dump()), 400
    
    if supplier_alert_model is None or not supplier_alert_model.is_trained:
        return jsonify(ErrorResponse(
            error="ModelNotReady",
            message="Supplier alert model not trained. Please train the model first."
        ).model_dump()), 503
    
    alerts = []
    high_risk = 0
    critical_risk = 0
    
    for req in data.alerts:
        alert_df = pd.DataFrame([{
            "date": datetime.now().strftime("%Y-%m-%d"),
            "day_of_week": datetime.now().weekday(),
            "month": datetime.now().month,
            "category": req.category,
            "supplier_id": req.supplier_id,
            "current_stock": req.current_stock,
            "min_stock": req.min_stock,
            "supplier_reliability": req.supplier_reliability,
            "lead_time_days": req.lead_time_days,
            "days_since_last_order": req.days_since_last_order,
            "on_time_delivery": int(req.on_time_delivery_rate > 0.5),
            "demand": 0,
            "stockout": 0,
        }])
        
        try:
            model_risk_score = float(supplier_alert_model.predict_risk(alert_df)[0])
        except Exception:
            model_risk_score = 0.0

        risk_score, risk_level, alert_type, action, days_to_stockout = build_supplier_alert_details(
            alert_df=alert_df,
            current_stock=req.current_stock,
            min_stock=req.min_stock,
            supplier_reliability=req.supplier_reliability,
            on_time_delivery_rate=req.on_time_delivery_rate,
            risk_score=model_risk_score,
        )

        if risk_level == "high":
            high_risk += 1
        elif risk_level == "critical":
            critical_risk += 1
        
        alerts.append(SupplierAlertResponse(
            supplier_id=req.supplier_id,
            supplier_name=req.supplier_name,
            risk_score=risk_score,
            risk_level=risk_level,
            alert_type=alert_type,
            recommended_action=action,
            estimated_days_to_stockout=days_to_stockout
        ))
    
    response = BatchSupplierAlertResponse(
        alerts=alerts,
        total_suppliers=len(alerts),
        high_risk_count=high_risk,
        critical_risk_count=critical_risk
    )
    
    return jsonify(response.model_dump())


@api_bp.route("/products", methods=["GET"])
@require_api_key
def get_products():
    """Get all products with current stock info."""
    if products_df is None or products_df.empty:
        return jsonify(ProductsResponse(products=[], total=0).model_dump())
    
    products = []
    for _, row in products_df.iterrows():
        products.append(ProductInfo(
            product_id=row.get("product_id", ""),
            name=row.get("name", ""),
            category=row.get("category", ""),
            price=float(row.get("price", 0)),
            current_stock=int(row.get("current_stock", 0)),
            min_stock=int(row.get("min_stock", 0)),
            supplier_id=row.get("supplier_id", "")
        ))
    
    return jsonify(ProductsResponse(products=products, total=len(products)).model_dump())


@api_bp.route("/train", methods=["POST"])
@require_api_key
def train():
    """Train ML models with synthetic data."""
    try:
        data = TrainRequest(**request.get_json())
    except Exception:
        data = TrainRequest()
    
    start_time = time.time()
    
    try:
        metrics = train_models(n_samples=data.n_samples)
    except Exception as e:
        return jsonify(ErrorResponse(
            error="TrainingError",
            message=f"Training failed: {str(e)}"
        ).model_dump()), 500
    
    # Reload models after training
    load_models()
    
    training_time = time.time() - start_time
    
    response = TrainResponse(
        status="success",
        message="Models trained successfully",
        metrics=metrics,
        training_time_seconds=round(training_time, 2)
    )
    
    return jsonify(response.model_dump())


# Initialize models on import
load_models()