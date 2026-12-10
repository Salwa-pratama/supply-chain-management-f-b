import pandas as pd
import numpy as np
import joblib
import os
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
from config import config

class StockPredictor:
    def __init__(self):
        self.models = {}
        self.model_dir = config.MODEL_DIR
        os.makedirs(self.model_dir, exist_ok=True)
    
    def prepare_features(self, df: pd.DataFrame, product_id: str) -> pd.DataFrame:
        """Prepare features for a single product"""
        product_df = df[df['product_id'] == product_id].copy()
        product_df = product_df.sort_values('date')
        product_df['date'] = pd.to_datetime(product_df['date'])
        
        # Time-based features
        product_df['day_of_week'] = product_df['date'].dt.dayofweek
        product_df['day_of_month'] = product_df['date'].dt.day
        product_df['month'] = product_df['date'].dt.month
        product_df['quarter'] = product_df['date'].dt.quarter
        product_df['is_weekend'] = product_df['is_weekend'].astype(int)
        product_df['is_ramadhan'] = product_df['is_ramadhan'].astype(int)
        product_df['is_rainy'] = product_df['is_rainy'].astype(int)
        
        # Lag features (previous days sales)
        for lag in [1, 2, 3, 7, 14, 30]:
            product_df[f'lag_{lag}'] = product_df['quantity_sold'].shift(lag)
        
        # Rolling statistics
        for window in [7, 14, 30]:
            product_df[f'rolling_mean_{window}'] = product_df['quantity_sold'].rolling(window=window, min_periods=1).mean()
            product_df[f'rolling_std_{window}'] = product_df['quantity_sold'].rolling(window=window, min_periods=1).std()
            product_df[f'rolling_max_{window}'] = product_df['quantity_sold'].rolling(window=window, min_periods=1).max()
            product_df[f'rolling_min_{window}'] = product_df['quantity_sold'].rolling(window=window, min_periods=1).min()
        
        # Expanding features
        product_df['expanding_mean'] = product_df['quantity_sold'].expanding().mean()
        product_df['expanding_std'] = product_df['quantity_sold'].expanding().std()
        
        # Trend features
        product_df['trend_7'] = product_df['quantity_sold'].rolling(7).apply(
            lambda x: np.polyfit(range(len(x)), x, 1)[0] if len(x) == 7 else 0, raw=True
        )
        
        # Fill NaN values
        product_df = product_df.fillna(method='bfill').fillna(0)
        
        return product_df
    
    def train_lightgbm(self, df: pd.DataFrame, product_id: str) -> Any:
        """Train LightGBM model for a product"""
        try:
            import lightgbm as lgb
        except ImportError:
            print("LightGBM not available, using fallback")
            return self.train_fallback(df, product_id)
        
        product_df = self.prepare_features(df, product_id)
        
        if len(product_df) < config.MIN_HISTORY_DAYS:
            return self.train_fallback(df, product_id)
        
        # Features and target
        feature_cols = [c for c in product_df.columns if c not in [
            'date', 'product_id', 'product_name', 'category', 'quantity_sold', 
            'unit_price', 'revenue'
        ]]
        
        X = product_df[feature_cols]
        y = product_df['quantity_sold']
        
        # Train-test split (last 30 days for validation)
        split_idx = len(product_df) - 30
        X_train, X_val = X.iloc[:split_idx], X.iloc[split_idx:]
        y_train, y_val = y.iloc[:split_idx], y.iloc[split_idx:]
        
        # LightGBM dataset
        train_data = lgb.Dataset(X_train, label=y_train)
        val_data = lgb.Dataset(X_val, label=y_val, reference=train_data)
        
        params = {
            'objective': 'poisson',
            'metric': 'mae',
            'boosting_type': 'gbdt',
            'num_leaves': 31,
            'learning_rate': 0.05,
            'feature_fraction': 0.9,
            'bagging_fraction': 0.8,
            'bagging_freq': 5,
            'verbose': -1,
            'random_state': 42,
        }
        
        model = lgb.train(
            params,
            train_data,
            valid_sets=[val_data],
            num_boost_round=200,
            callbacks=[lgb.early_stopping(20), lgb.log_evaluation(0)]
        )
        
        # Save model
        model_path = os.path.join(self.model_dir, f"lgbm_{product_id}.txt")
        model.save_model(model_path)
        
        return {'model': model, 'features': feature_cols, 'type': 'lightgbm'}
    
    def train_fallback(self, df: pd.DataFrame, product_id: str) -> Any:
        """Fallback: Simple moving average + exponential smoothing"""
        product_df = df[df['product_id'] == product_id].copy()
        product_df = product_df.sort_values('date')
        
        if len(product_df) < 7:
            # Not enough data, use global average
            avg_sales = product_df['quantity_sold'].mean() if len(product_df) > 0 else 10
            return {'type': 'naive', 'avg_sales': float(avg_sales)}
        
        # Exponential smoothing
        alpha = 0.3
        smoothed = product_df['quantity_sold'].ewm(alpha=alpha).mean().iloc[-1]
        
        # Weekly seasonal pattern
        product_df['day_of_week'] = pd.to_datetime(product_df['date']).dt.dayofweek
        weekly_pattern = product_df.groupby('day_of_week')['quantity_sold'].mean()
        
        return {
            'type': 'exponential_smoothing',
            'smoothed_value': float(smoothed),
            'weekly_pattern': weekly_pattern.to_dict(),
            'avg_sales': float(product_df['quantity_sold'].mean())
        }
    
    def train_all_models(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Train models for all products"""
        product_ids = df['product_id'].unique()
        results = {}
        
        for product_id in product_ids:
            try:
                model = self.train_lightgbm(df, product_id)
                self.models[product_id] = model
                results[product_id] = {'status': 'success', 'model_type': model.get('type', 'lightgbm')}
            except Exception as e:
                print(f"Error training {product_id}: {e}")
                model = self.train_fallback(df, product_id)
                self.models[product_id] = model
                results[product_id] = {'status': 'fallback', 'model_type': model.get('type', 'fallback')}
        
        return results
    
    def predict(self, df: pd.DataFrame, product_id: str, horizon_days: int = 30) -> Dict[str, Any]:
        """Generate predictions for a product"""
        if product_id not in self.models:
            # Train on the fly
            self.train_lightgbm(df, product_id)
        
        model = self.models[product_id]
        product_df = df[df['product_id'] == product_id].copy()
        product_df = product_df.sort_values('date')
        
        product_name = product_df['product_name'].iloc[0] if len(product_df) > 0 else product_id
        category = product_df['category'].iloc[0] if len(product_df) > 0 else 'unknown'
        unit_price = product_df['unit_price'].iloc[0] if len(product_df) > 0 else 0
        
        # Get current stock info (would come from backend)
        current_stock = 100  # Placeholder
        min_stock = 20
        
        if model['type'] == 'lightgbm':
            return self._predict_lightgbm(df, product_id, model, horizon_days, product_name, category, unit_price, current_stock, min_stock)
        else:
            return self._predict_fallback(model, horizon_days, product_name, category, unit_price, current_stock, min_stock)
    
    def _predict_lightgbm(self, df: pd.DataFrame, product_id: str, model: Dict, horizon_days: int, 
                          product_name: str, category: str, unit_price: float, 
                          current_stock: float, min_stock: float) -> Dict[str, Any]:
        """Generate predictions using LightGBM model"""
        # Prepare future dates
        last_date = pd.to_datetime(df[df['product_id'] == product_id]['date'].max())
        future_dates = pd.date_range(start=last_date + timedelta(days=1), periods=horizon_days, freq='D')
        
        # Create future feature dataframe
        future_df = pd.DataFrame({'date': future_dates})
        future_df['product_id'] = product_id
        future_df['product_name'] = product_name
        future_df['category'] = category
        future_df['is_weekend'] = future_df['date'].dt.dayofweek >= 5
        future_df['is_ramadhan'] = future_df['date'].dt.month.isin(config.RAMADHAN_MONTHS)
        future_df['is_rainy'] = future_df['date'].dt.month.isin(config.RAINY_SEASON_MONTHS)
        
        # We need historical data for lag features
        hist_df = self.prepare_features(df, product_id)
        last_row = hist_df.iloc[-1:].copy()
        
        predictions = []
        for i, future_date in enumerate(future_dates):
            # Update lag features
            if i == 0:
                # Use last known values
                pred_row = last_row.copy()
            else:
                # Use previous prediction
                pred_row = pred_row.copy()
            
            pred_row['date'] = future_date
            pred_row['day_of_week'] = future_date.dayofweek
            pred_row['day_of_month'] = future_date.day
            pred_row['month'] = future_date.month
            pred_row['quarter'] = future_date.quarter
            pred_row['is_weekend'] = int(future_date.dayofweek >= 5)
            pred_row['is_ramadhan'] = int(future_date.month in config.RAMADHAN_MONTHS)
            pred_row['is_rainy'] = int(future_date.month in config.RAINY_SEASON_MONTHS)
            
            # Update lags
            if i == 0:
                pred_row['lag_1'] = hist_df['quantity_sold'].iloc[-1]
                pred_row['lag_2'] = hist_df['quantity_sold'].iloc[-2] if len(hist_df) > 1 else pred_row['lag_1']
                pred_row['lag_3'] = hist_df['quantity_sold'].iloc[-3] if len(hist_df) > 2 else pred_row['lag_1']
                pred_row['lag_7'] = hist_df['quantity_sold'].iloc[-7] if len(hist_df) > 7 else pred_row['lag_1']
                pred_row['lag_14'] = hist_df['quantity_sold'].iloc[-14] if len(hist_df) > 14 else pred_row['lag_1']
                pred_row['lag_30'] = hist_df['quantity_sold'].iloc[-30] if len(hist_df) > 30 else pred_row['lag_1']
            else:
                pred_row['lag_1'] = predictions[-1]
            
            # Predict
            X_pred = pred_row[model['features']].fillna(0)
            pred = max(0, model['model'].predict(X_pred)[0])
            predictions.append(pred)
        
        daily_forecast = [
            {'date': d.strftime('%Y-%m-%d'), 'predicted_qty': round(p, 2)}
            for d, p in zip(future_dates, predictions)
        ]
        
        total_needed = sum(predictions)
        days_until_stockout = current_stock / (total_needed / horizon_days) if total_needed > 0 else 999
        
        return {
            'product_id': product_id,
            'product_name': product_name,
            'category': category,
            'daily_forecast': daily_forecast,
            'total_predicted': round(total_needed, 2),
            'current_stock': current_stock,
            'min_stock': min_stock,
            'days_until_stockout': round(days_until_stockout, 1),
            'recommended_po_qty': max(0, round(total_needed * 1.2 - current_stock, 0)),
            'confidence': 0.85
        }
    
    def _predict_fallback(self, model: Dict, horizon_days: int, product_name: str, 
                          category: str, unit_price: float, current_stock: float, min_stock: float) -> Dict[str, Any]:
        """Generate predictions using fallback model"""
        if model['type'] == 'exponential_smoothing':
            base_pred = model['smoothed_value']
            weekly_pattern = model.get('weekly_pattern', {})
        else:
            base_pred = model['avg_sales']
            weekly_pattern = {}
        
        future_dates = pd.date_range(start=datetime.now() + timedelta(days=1), periods=horizon_days, freq='D')
        
        predictions = []
        for d in future_dates:
            dow = d.dayofweek
            seasonal_factor = weekly_pattern.get(dow, 1.0) / max(weekly_pattern.values()) if weekly_pattern else 1.0
            pred = base_pred * seasonal_factor
            # Add some noise
            pred = max(0, pred + np.random.normal(0, base_pred * 0.1))
            predictions.append(pred)
        
        daily_forecast = [
            {'date': d.strftime('%Y-%m-%d'), 'predicted_qty': round(p, 2)}
            for d, p in zip(future_dates, predictions)
        ]
        
        total_needed = sum(predictions)
        
        return {
            'product_id': product_name.lower().replace(' ', '_'),
            'product_name': product_name,
            'category': category,
            'daily_forecast': daily_forecast,
            'total_predicted': round(total_needed, 2),
            'current_stock': current_stock,
            'min_stock': min_stock,
            'days_until_stockout': round(current_stock / (total_needed / horizon_days), 1) if total_needed > 0 else 999,
            'recommended_po_qty': max(0, round(total_needed * 1.2 - current_stock, 0)),
            'confidence': 0.65
        }


def train_and_save_models():
    """Main training function"""
    from data.generator import save_dummy_data
    
    print("Generating dummy data...")
    sales_df, _ = save_dummy_data()
    
    print("Training models...")
    predictor = StockPredictor()
    results = predictor.train_all_models(sales_df)
    
    print(f"Training complete. Results: {results}")
    
    # Save model metadata
    metadata = {
        'trained_at': datetime.now().isoformat(),
        'products': list(results.keys()),
        'results': results
    }
    joblib.dump(metadata, os.path.join(config.MODEL_DIR, 'metadata.pkl'))
    
    return predictor, results


if __name__ == "__main__":
    train_and_save_models()