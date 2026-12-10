from flask import Flask
from flask_cors import CORS
import os
import logging

from config import config
from api.routes import api_bp


def create_app() -> Flask:
    """Create and configure Flask application."""
    app = Flask(__name__)
    
    # Configuration
    app.config["DEBUG"] = config.FLASK_DEBUG
    app.config["ENV"] = config.FLASK_ENV
    
    # Enable CORS
    CORS(app, origins=["*"])
    
    # Setup logging
    if not app.debug:
        logging.basicConfig(level=logging.INFO)
    
    # Register blueprints
    app.register_blueprint(api_bp)
    
    # Root endpoint
    @app.route("/", methods=["GET"])
    def index():
        return {
            "service": "ML Service",
            "version": "1.0.0",
            "status": "running",
            "endpoints": {
                "health": "/api/v1/ml/health",
                "predict": "/api/v1/ml/predict",
                "predict_batch": "/api/v1/ml/predict/batch",
                "supplier_alerts": "/api/v1/ml/supplier-alerts",
                "supplier_alerts_batch": "/api/v1/ml/supplier-alerts/batch",
                "products": "/api/v1/ml/products",
                "train": "/api/v1/ml/train"
            }
        }
    
    # Error handlers
    @app.errorhandler(404)
    def not_found(e):
        return {"error": "Not Found", "message": "Endpoint not found"}, 404
    
    @app.errorhandler(500)
    def internal_error(e):
        app.logger.error(f"Internal server error: {e}")
        return {"error": "Internal Server Error", "message": "An unexpected error occurred"}, 500
    
    return app


app = create_app()


if __name__ == "__main__":
    # Ensure model directory exists
    os.makedirs(config.MODEL_DIR, exist_ok=True)
    os.makedirs(config.DATA_DIR, exist_ok=True)
    
    print(f"Starting ML Service on {config.HOST}:{config.PORT}")
    print(f"API Key: {config.API_KEY}")
    print(f"Model directory: {config.MODEL_DIR}")
    print(f"Data directory: {config.DATA_DIR}")
    
    app.run(host=config.HOST, port=config.PORT, debug=config.FLASK_DEBUG)