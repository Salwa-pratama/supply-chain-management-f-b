import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    # Flask
    FLASK_ENV = os.getenv('FLASK_ENV', 'development')
    FLASK_DEBUG = os.getenv('FLASK_DEBUG', 'True').lower() == 'true'
    PORT = int(os.getenv('ML_SERVICE_PORT', 5001))
    HOST = os.getenv('ML_SERVICE_HOST', '0.0.0.0')
    
    # API Security
    API_KEY = os.getenv('ML_SERVICE_API_KEY', 'dev-secret-key-change-in-production')
    
    # Model Storage
    MODEL_DIR = os.getenv('ML_MODEL_DIR', './models/saved')
    DATA_DIR = os.getenv('ML_DATA_DIR', './data')
    
    # Prediction Defaults
    DEFAULT_HORIZON_DAYS = 30
    MIN_HISTORY_DAYS = 30
    
    # NestJS Backend URL (for callbacks if needed)
    BACKEND_URL = os.getenv('BACKEND_URL', 'http://localhost:3001/api/v1')
    
    # Dummy Data Generation
    DUMMY_PRODUCTS_COUNT = 50
    DUMMY_DAYS_HISTORY = 365
    DUMMY_CATEGORIES = ['minuman', 'makanan', 'snack', 'paket']
    
    # Seasonal Patterns (Indonesian context)
    RAMADHAN_MONTHS = [3, 4]  # Approximate
    LEBARAN_BOOST = 1.5
    WEEKEND_BOOST = 1.3
    RAINY_SEASON_MONTHS = [11, 12, 1, 2]
    HOT_DRINK_RAINY_BOOST = 1.4
    
    # Supplier alert thresholds
    LOW_STOCK_THRESHOLD = float(os.getenv('LOW_STOCK_THRESHOLD', 0.2))
    CRITICAL_STOCK_THRESHOLD = float(os.getenv('CRITICAL_STOCK_THRESHOLD', 0.1))

config = Config()