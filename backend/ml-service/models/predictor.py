import os
import joblib
import pandas as pd
import numpy as np
import random
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
import warnings
warnings.filterwarnings("ignore")

from config import config


class StockPredictor:
    """ML model for predicting stock demand."""
    
    def __init__(self):
        self.model = None
        self.scaler = StandardScaler()
        self.label_encoders = {}
        self.feature_columns = []
        self.is_trained = False
        self.metrics = {}
        
    def prepare_features(self, df: pd.DataFrame) -> Tuple[np.ndarray, np.ndarray]:
        """Prepare features for training/prediction."""
        df = df.copy()
        
        # Encode categorical features
        categorical_cols = ["category", "supplier_id"]
        for col in categorical_cols:
            if col not in self.label_encoders:
                self.label_encoders[col] = LabelEncoder()
                df[col] = self.label_encoders[col].fit_transform(df[col].fillna("").astype(str))
            else:
                # Handle unseen categories
                known_classes = set(self.label_encoders[col].classes_)
                df[col] = df[col].fillna("").astype(str).apply(
                    lambda x: self.label_encoders[col].transform([x])[0]
                    if x in known_classes else -1
                )
        
        # Feature engineering.
        # Catatan: JANGAN memakai fitur turunan target (mis. demand / stock),
        # karena saat inference nilai demand belum diketahui (diisi 0) sehingga
        # model akan selalu memprediksi 0.
        df["stock_ratio"] = df["current_stock"] / (df["min_stock"] + 1)
        df["lead_time_reliability"] = df["lead_time_days"] * df["supplier_reliability"]
        
        # Select features
        self.feature_columns = [
            "day_of_week", "month", "category", "supplier_id",
            "current_stock", "min_stock", "supplier_reliability",
            "lead_time_days", "days_since_last_order",
            "stock_ratio", "lead_time_reliability"
        ]
        
        X = df[self.feature_columns].values
        y = df["demand"].values
        
        return X, y
    
    def train(self, df: pd.DataFrame) -> Dict:
        """Train the stock prediction model."""
        print("Preparing features...")
        X, y = self.prepare_features(df)
        
        # Scale features
        X_scaled = self.scaler.fit_transform(X)
        
        # Split data
        X_train, X_test, y_train, y_test = train_test_split(
            X_scaled, y, test_size=0.2, random_state=42
        )
        
        # Train model
        print("Training Random Forest model...")
        self.model = RandomForestRegressor(
            n_estimators=100,
            max_depth=10,
            min_samples_split=5,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1
        )
        self.model.fit(X_train, y_train)
        
        # Evaluate
        y_pred = self.model.predict(X_test)
        mae = mean_absolute_error(y_test, y_pred)
        mse = mean_squared_error(y_test, y_pred)
        r2 = r2_score(y_test, y_pred)
        
        self.is_trained = True
        
        metrics = {
            "mae": float(mae),
            "mse": float(mse),
            "rmse": float(np.sqrt(mse)),
            "r2": float(r2),
            "n_samples": len(df),
            "feature_importance": dict(zip(self.feature_columns, self.model.feature_importances_.tolist()))
        }
        self.metrics = metrics
        
        print(f"Training complete - MAE: {mae:.2f}, RMSE: {np.sqrt(mse):.2f}, R2: {r2:.3f}")
        return metrics
    
    def predict(self, df: pd.DataFrame) -> np.ndarray:
        """Make predictions on new data."""
        if not self.is_trained or self.model is None:
            raise ValueError("Model not trained yet. Call train() first.")
        
        X, _ = self.prepare_features(df)
        X_scaled = self.scaler.transform(X)
        predictions = self.model.predict(X_scaled)
        return np.maximum(predictions, 0)  # Ensure non-negative predictions

    def predict_with_confidence(self, df: pd.DataFrame) -> Tuple[np.ndarray, np.ndarray]:
        """Predict daily demand alongside per-sample confidence score from tree ensemble variance."""
        if not self.is_trained or self.model is None:
            raise ValueError("Model not trained yet. Call train() first.")

        X, _ = self.prepare_features(df)
        X_scaled = self.scaler.transform(X)
        mean_pred = np.maximum(self.model.predict(X_scaled), 0)

        # Hitung konsistensi prediksi antar pohon di Random Forest
        tree_preds = np.array([est.predict(X_scaled) for est in self.model.estimators_])
        std_pred = np.std(tree_preds, axis=0)
        cv = std_pred / np.maximum(mean_pred, 1.0)
        confidences = np.clip(0.94 * (1.0 - 0.45 * np.minimum(cv, 1.0)), 0.62, 0.95)
        return mean_pred, np.round(confidences, 2)
    
    def save(self, path: str = None):
        """Save model to disk."""
        if path is None:
            path = os.path.join(config.MODEL_DIR, "stock_predictor.joblib")
        
        os.makedirs(os.path.dirname(path), exist_ok=True)
        model_data = {
            "model": self.model,
            "scaler": self.scaler,
            "label_encoders": self.label_encoders,
            "feature_columns": self.feature_columns,
            "is_trained": self.is_trained,
            "metrics": self.metrics,
        }
        joblib.dump(model_data, path)
        print(f"Model saved to {path}")
    
    def load(self, path: str = None):
        """Load model from disk."""
        if path is None:
            path = os.path.join(config.MODEL_DIR, "stock_predictor.joblib")
        
        if not os.path.exists(path):
            raise FileNotFoundError(f"Model file not found: {path}")
        
        model_data = joblib.load(path)
        self.model = model_data["model"]
        self.scaler = model_data["scaler"]
        self.label_encoders = model_data["label_encoders"]
        self.feature_columns = model_data["feature_columns"]
        self.is_trained = model_data["is_trained"]
        self.metrics = model_data.get("metrics", {})
        print(f"Model loaded from {path}")


class SupplierAlertModel:
    """ML model for predicting supplier reliability issues."""
    
    def __init__(self):
        self.model = None
        self.scaler = StandardScaler()
        self.label_encoders = {}
        self.feature_columns = []
        self.is_trained = False
        self.metrics = {}
    
    def prepare_features(self, df: pd.DataFrame) -> Tuple[np.ndarray, np.ndarray]:
        """Prepare features for supplier alert prediction."""
        df = df.copy()
        
        # Encode categorical features
        categorical_cols = ["category", "supplier_id"]
        for col in categorical_cols:
            if col not in self.label_encoders:
                self.label_encoders[col] = LabelEncoder()
                df[col] = self.label_encoders[col].fit_transform(df[col].fillna("").astype(str))
            else:
                known_classes = set(self.label_encoders[col].classes_)
                df[col] = df[col].fillna("").astype(str).apply(
                    lambda x: self.label_encoders[col].transform([x])[0]
                    if x in known_classes else -1
                )
        
        # Feature engineering for supplier alerts
        df["stock_ratio"] = df["current_stock"] / (df["min_stock"] + 1)
        df["delivery_risk"] = (1 - df["supplier_reliability"]) * df["lead_time_days"]
        df["stockout_risk"] = (1 - df["stock_ratio"]) * (1 - df["on_time_delivery"])
        
        self.feature_columns = [
            "day_of_week", "month", "category", "supplier_id",
            "current_stock", "min_stock", "supplier_reliability",
            "lead_time_days", "days_since_last_order",
            "on_time_delivery", "stock_ratio", "delivery_risk", "stockout_risk"
        ]
        
        X = df[self.feature_columns].values
        y = df["stockout"].values  # Binary classification: stockout risk
        
        return X, y
    
    def train(self, df: pd.DataFrame) -> Dict:
        """Train the supplier alert model."""
        print("Preparing supplier alert features...")
        X, y = self.prepare_features(df)
        
        # Scale features
        X_scaled = self.scaler.fit_transform(X)
        
        # Split data
        X_train, X_test, y_train, y_test = train_test_split(
            X_scaled, y, test_size=0.2, random_state=42, stratify=y
        )
        
        # Train Gradient Boosting for better classification
        print("Training Gradient Boosting model for supplier alerts...")
        self.model = GradientBoostingRegressor(
            n_estimators=100,
            max_depth=5,
            learning_rate=0.1,
            random_state=42
        )
        self.model.fit(X_train, y_train)
        
        # Evaluate
        y_pred = self.model.predict(X_test)
        y_pred_binary = (y_pred > 0.5).astype(int)
        
        from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
        accuracy = accuracy_score(y_test, y_pred_binary)
        precision = precision_score(y_test, y_pred_binary, zero_division=0)
        recall = recall_score(y_test, y_pred_binary, zero_division=0)
        f1 = f1_score(y_test, y_pred_binary, zero_division=0)
        
        self.is_trained = True
        
        metrics = {
            "accuracy": float(accuracy),
            "precision": float(precision),
            "recall": float(recall),
            "f1_score": float(f1),
            "n_samples": len(df),
            "feature_importance": dict(zip(self.feature_columns, self.model.feature_importances_.tolist()))
        }
        
        print(f"Training complete - Accuracy: {accuracy:.3f}, Precision: {precision:.3f}, Recall: {recall:.3f}, F1: {f1:.3f}")
        return metrics
    
    def predict_risk(self, df: pd.DataFrame) -> np.ndarray:
        """Predict stockout risk probability (0-1)."""
        if not self.is_trained or self.model is None:
            raise ValueError("Model not trained yet. Call train() first.")
        
        X, _ = self.prepare_features(df)
        X_scaled = self.scaler.transform(X)
        predictions = self.model.predict(X_scaled)
        return np.clip(predictions, 0, 1)
    
    def save(self, path: str = None):
        """Save model to disk."""
        if path is None:
            path = os.path.join(config.MODEL_DIR, "supplier_alert_model.joblib")
        
        os.makedirs(os.path.dirname(path), exist_ok=True)
        model_data = {
            "model": self.model,
            "scaler": self.scaler,
            "label_encoders": self.label_encoders,
            "feature_columns": self.feature_columns,
            "is_trained": self.is_trained
        }
        joblib.dump(model_data, path)
        print(f"Supplier alert model saved to {path}")
    
    def load(self, path: str = None):
        """Load model from disk."""
        if path is None:
            path = os.path.join(config.MODEL_DIR, "supplier_alert_model.joblib")
        
        if not os.path.exists(path):
            raise FileNotFoundError(f"Model file not found: {path}")
        
        model_data = joblib.load(path)
        self.model = model_data["model"]
        self.scaler = model_data["scaler"]
        self.label_encoders = model_data["label_encoders"]
        self.feature_columns = model_data["feature_columns"]
        self.is_trained = model_data["is_trained"]
        print(f"Supplier alert model loaded from {path}")


def train_models(n_samples: Optional[int] = None):
    """Train both models using generated data."""
    from data.generator import generate_dummy_sales_data, generate_supplier_stock_data
    import pandas as pd
    
    print("Loading training data...")
    sales_df = generate_dummy_sales_data()
    if n_samples and n_samples > 0 and len(sales_df) > n_samples:
        sales_df = sales_df.sample(n=n_samples, random_state=42)
    supplier_df = generate_supplier_stock_data()
    
    # Convert sales data to format expected by models
    # We need: date, day_of_week, month, category, supplier_id, demand, current_stock, min_stock, 
    # supplier_reliability, lead_time_days, days_since_last_order, on_time_delivery, stockout
    df_rows = []
    for _, row in sales_df.iterrows():
        # Get a random supplier for this category
        supplier_df_cat = supplier_df[supplier_df['supplier_category'] == row['category']]
        if len(supplier_df_cat) > 0:
            supplier_row = supplier_df_cat.sample(1).iloc[0]
            supplier_id = supplier_row['supplier_id']
            supplier_reliability = supplier_row['supplier_reliability']
            lead_time_days = supplier_row['lead_time_days']
        else:
            supplier_id = "sup_default"
            supplier_reliability = 0.9
            lead_time_days = 3
        
        current_stock = random.randint(10, 200)
        min_stock = random.randint(5, 50)
        days_since_last_order = random.randint(1, 14)
        on_time_delivery = 1 if random.random() < supplier_reliability else 0
        stockout = 1 if current_stock <= min_stock * 0.2 else 0
        
        df_rows.append({
            "date": row['date'],
            "day_of_week": row['day_of_week'],
            "month": row['month'],
            "category": row['category'],
            "supplier_id": supplier_id,
            "demand": row['quantity_sold'],
            "current_stock": current_stock,
            "min_stock": min_stock,
            "supplier_reliability": supplier_reliability,
            "lead_time_days": lead_time_days,
            "days_since_last_order": days_since_last_order,
            "on_time_delivery": on_time_delivery,
            "stockout": stockout,
        })
    
    df = pd.DataFrame(df_rows)
    
    # Train stock predictor
    print("\n=== Training Stock Predictor ===")
    stock_predictor = StockPredictor()
    stock_metrics = stock_predictor.train(df)
    stock_predictor.save()
    
    # Train supplier alert model
    print("\n=== Training Supplier Alert Model ===")
    supplier_model = SupplierAlertModel()
    supplier_metrics = supplier_model.train(df)
    supplier_model.save()
    
    print("\n=== All models trained successfully! ===")
    return {
        "stock_predictor": stock_metrics,
        "supplier_alert": supplier_metrics
    }


if __name__ == "__main__":
    train_models()