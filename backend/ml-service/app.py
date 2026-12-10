from flask import Flask
from flask_cors import CORS
import os
from config import config
from api.routes import ml_bp

def create_app():
    app = Flask(__name__)
    
    # Configuration
    app.config['DATA_DIR'] = config.DATA_DIR
    app.config['MODEL_DIR'] = config.MODEL_DIR
    app.config['API_KEY'] = config.API_KEY
    
    # CORS
    CORS(app, origins=['*'])
    
    # Register blueprints
    app.register_blueprint(ml_bp)
    
    # Ensure directories exist
    os.makedirs(config.DATA_DIR, exist_ok=True)
    os.makedirs(config.MODEL_DIR, exist_ok=True)
    
    @app.route('/', methods=['GET'])
    def index():
        return jsonify({
            'service': 'SCM F&B ML Stock Prediction Service',
            'version': '1.0.0',
            'endpoints': {
                'health': '/api/v1/ml/health',
                'predict': '/api/v1/ml/predict (POST)',
                'predict_single': '/api/v1/ml/predict/<product_id> (GET)',
                'supplier_alerts': '/api/v1/ml/suppliers/alerts (GET)',
                'train': '/api/v1/ml/train (POST)',
                'regenerate_data': '/api/v1/ml/data/regenerate (POST)',
                'products': '/api/v1/ml/products (GET)',
                'model_info': '/api/v1/ml/model/info/<product_id> (GET)',
            },
            'auth': 'X-API-Key header required for all endpoints except /health'
        })
    
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({'error': 'Endpoint not found'}), 404
    
    @app.errorhandler(500)
    def server_error(e):
        return jsonify({'error': 'Internal server error'}), 500
    
    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host=config.HOST, port=config.PORT, debug=config.FLASK_DEBUG)