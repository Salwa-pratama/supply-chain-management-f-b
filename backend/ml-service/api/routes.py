from flask import Blueprint, request, jsonify, current_app
import pandas as pd
import os
import traceback
from datetime import datetime
from models.predictor import StockPredictor, train_and_save_models
from data.generator import generate_dummy_sales_data, generate_supplier_stock_data
from api.schemas import PredictionRequest, PredictionResponse, HealthResponse, TrainingResponse

ml_bp = Blueprint('ml', __name__, url_prefix='/api/v1/ml')

# Global predictor instance
_predictor = None
_sales_df = None
_supplier_df = None

def get_predictor():
    """Get or create predictor instance"""
    global _predictor, _sales_df, _supplier_df
    
    if _predictor is None:
        _predictor = StockPredictor()
        # Load or generate data
        data_path = os.path.join(current_app.config['DATA_DIR'], 'sample_sales.csv')
        if os.path.exists(data_path):
            _sales_df = pd.read_csv(data_path)
        else:
            _sales_df = generate_dummy_sales_data()
        
        supplier_path = os.path.join(current_app.config['DATA_DIR'], 'supplier_stock.csv')
        if os.path.exists(supplier_path):
            _supplier_df = pd.read_csv(supplier_path)
        else:
            _supplier_df = generate_supplier_stock_data()
        
        # Train models if not already trained
        metadata_path = os.path.join(current_app.config['MODEL_DIR'], 'metadata.pkl')
        if not os.path.exists(metadata_path):
            train_and_save_models()
    
    return _predictor

def get_sales_df():
    global _sales_df
    if _sales_df is None:
        get_predictor()  # This will load data
    return _sales_df

def get_supplier_df():
    global _supplier_df
    if _supplier_df is None:
        get_predictor()
    return _supplier_df

def check_api_key():
    """Verify API key from header"""
    api_key = request.headers.get('X-API-Key') or request.args.get('api_key')
    expected_key = current_app.config.get('API_KEY', 'dev-api-key-change-in-production')
    return api_key == expected_key

@ml_bp.before_request
def verify_api_key():
    if request.endpoint and 'health' not in request.endpoint:
        if not check_api_key():
            return jsonify({'error': 'Invalid or missing API key'}), 401

@ml_bp.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    predictor = get_predictor()
    return jsonify(HealthResponse(
        status='healthy',
        models_loaded=len(predictor.models),
        version='1.0.0'
    ).dict())

@ml_bp.route('/predict', methods=['POST'])
def predict_stock():
    """Generate stock predictions for products"""
    try:
        data = PredictionRequest(**request.get_json())
    except Exception as e:
        return jsonify({'error': f'Invalid request: {str(e)}'}), 400
    
    predictor = get_predictor()
    sales_df = get_sales_df()
    supplier_df = get_supplier_df()
    
    # Filter products if specified
    if data.product_ids:
        product_ids = data.product_ids
    else:
        product_ids = sales_df['product_id'].unique().tolist()
    
    predictions = []
    for product_id in product_ids:
        try:
            pred = predictor.predict(sales_df, product_id, data.horizon_days)
            predictions.append(pred)
        except Exception as e:
            current_app.logger.error(f"Prediction error for {product_id}: {e}")
            continue
    
    # Generate supplier alerts
    supplier_alerts = []
    if data.include_supplier_alert:
        for _, supplier in supplier_df.iterrows():
            if supplier['risk_level'] in ['critical', 'high']:
                supplier_alerts.append(SupplierAlert(
                    supplier_id=supplier['supplier_id'],
                    supplier_name=supplier['supplier_name'],
                    supplier_category=supplier['supplier_category'],
                    items_at_risk=[supplier['item_name']],
                    risk_level=supplier['risk_level'],
                    reliability=supplier['supplier_reliability'],
                    lead_time_days=supplier['lead_time_days']
                ).dict())
    
    response = PredictionResponse(
        predictions=predictions,
        supplier_alerts=supplier_alerts,
        generated_at=datetime.now(),
        horizon_days=data.horizon_days
    )
    
    return jsonify(response.dict())

@ml_bp.route('/predict/<product_id>', methods=['GET'])
def predict_single_product(product_id: str):
    """Generate prediction for a single product"""
    horizon_days = request.args.get('horizon_days', 30, type=int)
    
    predictor = get_predictor()
    sales_df = get_sales_df()
    
    try:
        pred = predictor.predict(sales_df, product_id, horizon_days)
        return jsonify(pred)
    except Exception as e:
        return jsonify({'error': f'Prediction failed: {str(e)}'}), 500

@ml_bp.route('/suppliers/alerts', methods=['GET'])
def get_supplier_alerts():
    """Get current supplier stock alerts"""
    supplier_df = get_supplier_df()
    
    alerts = []
    for _, supplier in supplier_df.iterrows():
        if supplier['risk_level'] in ['critical', 'high']:
            alerts.append({
                'supplier_id': supplier['supplier_id'],
                'supplier_name': supplier['supplier_name'],
                'supplier_category': supplier['supplier_category'],
                'item_name': supplier['item_name'],
                'current_stock': int(supplier['current_stock']),
                'min_stock': int(supplier['min_stock']),
                'risk_level': supplier['risk_level'],
                'reliability': supplier['supplier_reliability'],
                'lead_time_days': int(supplier['lead_time_days']),
            })
    
    return jsonify({
        'alerts': alerts,
        'total': len(alerts),
        'critical': len([a for a in alerts if a['risk_level'] == 'critical']),
        'high': len([a for a in alerts if a['risk_level'] == 'high']),
    })

@ml_bp.route('/train', methods=['POST'])
def train_models():
    """Retrain all models"""
    try:
        predictor, results = train_and_save_models()
        return jsonify(TrainingResponse(
            status='success',
            products_trained=len(results),
            results=results,
            trained_at=datetime.now()
        ).dict())
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': f'Training failed: {str(e)}'}), 500

@ml_bp.route('/data/regenerate', methods=['POST'])
def regenerate_data():
    """Regenerate dummy data and retrain"""
    try:
        global _sales_df, _supplier_df
        from data.generator import save_dummy_data
        
        _sales_df, _supplier_df = save_dummy_data()
        
        predictor, results = train_and_save_models()
        
        return jsonify({
            'status': 'success',
            'data_rows': len(_sales_df),
            'products': _sales_df['product_id'].nunique(),
            'training_results': results
        })
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': f'Data regeneration failed: {str(e)}'}), 500

@ml_bp.route('/products', methods=['GET'])
def list_products():
    """List all available products for prediction"""
    sales_df = get_sales_df()
    
    products = []
    for product_id in sales_df['product_id'].unique():
        product_data = sales_df[sales_df['product_id'] == product_id].iloc[0]
        products.append({
            'product_id': product_id,
            'product_name': product_data['product_name'],
            'category': product_data['category'],
            'avg_daily_sales': round(sales_df[sales_df['product_id'] == product_id]['quantity_sold'].mean(), 2),
            'unit_price': product_data['unit_price'],
        })
    
    return jsonify({
        'products': products,
        'total': len(products)
    })

@ml_bp.route('/model/info/<product_id>', methods=['GET'])
def model_info(product_id: str):
    """Get model information for a product"""
    predictor = get_predictor()
    
    if product_id in predictor.models:
        model = predictor.models[product_id]
        return jsonify({
            'product_id': product_id,
            'model_type': model.get('type', 'unknown'),
            'trained': True
        })
    else:
        return jsonify({
            'product_id': product_id,
            'model_type': 'none',
            'trained': False
        }), 404