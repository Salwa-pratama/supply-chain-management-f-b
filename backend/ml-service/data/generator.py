import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import random
import os
from config import config

np.random.seed(42)
random.seed(42)

PRODUCT_TEMPLATES = [
    # Minuman
    {"name": "Espresso", "category": "minuman", "base_price": 18000, "base_daily": 45, "is_hot": True},
    {"name": "Americano Ice", "category": "minuman", "base_price": 20000, "base_daily": 55, "is_hot": False},
    {"name": "Cappuccino", "category": "minuman", "base_price": 22000, "base_daily": 40, "is_hot": True},
    {"name": "Latte Ice", "category": "minuman", "base_price": 24000, "base_daily": 50, "is_hot": False},
    {"name": "Cold Brew", "category": "minuman", "base_price": 25000, "base_daily": 35, "is_hot": False},
    {"name": "Vietnam Drip", "category": "minuman", "base_price": 18000, "base_daily": 60, "is_hot": False},
    {"name": "Matcha Latte", "category": "minuman", "base_price": 26000, "base_daily": 30, "is_hot": False},
    {"name": "Chocolate Ice", "category": "minuman", "base_price": 22000, "base_daily": 45, "is_hot": False},
    {"name": "Thai Tea", "category": "minuman", "base_price": 20000, "base_daily": 55, "is_hot": False},
    {"name": "Lemon Tea", "category": "minuman", "base_price": 15000, "base_daily": 40, "is_hot": False},
    {"name": "Es Kopi Susu", "category": "minuman", "base_price": 18000, "base_daily": 65, "is_hot": False},
    {"name": "Caramel Macchiato", "category": "minuman", "base_price": 28000, "base_daily": 25, "is_hot": False},
    {"name": "Mochaccino", "category": "minuman", "base_price": 26000, "base_daily": 30, "is_hot": False},
    {"name": "Affogato", "category": "minuman", "base_price": 30000, "base_daily": 15, "is_hot": False},
    {"name": "Green Tea Latte", "category": "minuman", "base_price": 24000, "base_daily": 28, "is_hot": False},
    # Makanan
    {"name": "Croissant Butter", "category": "makanan", "base_price": 25000, "base_daily": 30, "is_hot": False},
    {"name": "Pain au Chocolat", "category": "makanan", "base_price": 28000, "base_daily": 25, "is_hot": False},
    {"name": "Bagel Cream Cheese", "category": "makanan", "base_price": 30000, "base_daily": 20, "is_hot": False},
    {"name": "Toast Avocado", "category": "makanan", "base_price": 35000, "base_daily": 18, "is_hot": False},
    {"name": "Nasi Goreng Spesial", "category": "makanan", "base_price": 35000, "base_daily": 40, "is_hot": True},
    {"name": "Mie Goreng Jawa", "category": "makanan", "base_price": 30000, "base_daily": 35, "is_hot": True},
    {"name": "Sandwich Tuna", "category": "makanan", "base_price": 28000, "base_daily": 22, "is_hot": False},
    {"name": "Club Sandwich", "category": "makanan", "base_price": 38000, "base_daily": 18, "is_hot": False},
    {"name": "Pancake Original", "category": "makanan", "base_price": 32000, "base_daily": 15, "is_hot": True},
    {"name": "French Toast", "category": "makanan", "base_price": 30000, "base_daily": 16, "is_hot": True},
    # Snack
    {"name": "Donat Cokelat", "category": "snack", "base_price": 15000, "base_daily": 40, "is_hot": False},
    {"name": "Donat Keju", "category": "snack", "base_price": 16000, "base_daily": 35, "is_hot": False},
    {"name": "Muffin Blueberry", "category": "snack", "base_price": 22000, "base_daily": 20, "is_hot": False},
    {"name": "Brownies Chunky", "category": "snack", "base_price": 20000, "base_daily": 25, "is_hot": False},
    {"name": "Cheesecake Slice", "category": "snack", "base_price": 35000, "base_daily": 12, "is_hot": False},
    {"name": "Tiramisu", "category": "snack", "base_price": 38000, "base_daily": 10, "is_hot": False},
    {"name": "Cookies Choco Chip", "category": "snack", "base_price": 18000, "base_daily": 30, "is_hot": False},
    {"name": "Banana Bread", "category": "snack", "base_price": 22000, "base_daily": 18, "is_hot": False},
    # Paket
    {"name": "Paket Sarapan Hemat", "category": "paket", "base_price": 40000, "base_daily": 50, "is_hot": True},
    {"name": "Paket Kopi + Donat", "category": "paket", "base_price": 30000, "base_daily": 45, "is_hot": False},
    {"name": "Paket Nasi + Es Teh", "category": "paket", "base_price": 35000, "base_daily": 40, "is_hot": True},
    {"name": "Paket Afternoon Tea", "category": "paket", "base_price": 55000, "base_daily": 15, "is_hot": False},
    {"name": "Paket Family Breakfast", "category": "paket", "base_price": 120000, "base_daily": 8, "is_hot": True},
    {"name": "Paket Meeting 4 Orang", "category": "paket", "base_price": 150000, "base_daily": 5, "is_hot": False},
    {"name": "Paket Ramadhan Spesial", "category": "paket", "base_price": 45000, "base_daily": 0, "is_hot": True},  # Seasonal
]

SUPPLIER_TEMPLATES = [
    {"name": "PT Kopi Nusantara", "category": "biji_kopi", "reliability": 0.95},
    {"name": "CV Susu Segar Jaya", "category": "susu", "reliability": 0.90},
    {"name": "Toko Bahan Kue Berkah", "category": "bahan_kue", "reliability": 0.88},
    {"name": "PT Teh Indonesia", "category": "teh", "reliability": 0.92},
    {"name": "UD Buah Segar", "category": "buah", "reliability": 0.85},
    {"name": "CV Gula Pasir Manis", "category": "gula", "reliability": 0.93},
    {"name": "PT Roti Tawar Sehat", "category": "roti", "reliability": 0.87},
    {"name": "Toko Bumbu Dapur Lengkap", "category": "bumbu", "reliability": 0.90},
]

def is_ramadhan(date):
    """Approximate Ramadhan detection (March-April)"""
    return date.month in config.RAMADHAN_MONTHS

def is_weekend(date):
    return date.weekday() >= 5  # 5=Saturday, 6=Sunday

def is_rainy_season(date):
    return date.month in config.RAINY_SEASON_MONTHS

def get_seasonal_multiplier(product, date):
    multiplier = 1.0
    
    # Weekend boost
    if is_weekend(date):
        multiplier *= config.WEEKEND_BOOST
    
    # Ramadhan boost (especially for paket and makanan)
    if is_ramadhan(date):
        if product['category'] in ['paket', 'makanan', 'minuman']:
            multiplier *= config.LEBARAN_BOOST
        # Paket Ramadhan only available during Ramadhan
        if 'Ramadhan' in product['name']:
            multiplier *= 5.0
    else:
        if 'Ramadhan' in product['name']:
            multiplier *= 0.0  # Not available outside Ramadhan
    
    # Rainy season boost for hot drinks
    if is_rainy_season(date) and product.get('is_hot', False):
        multiplier *= config.HOT_DRINK_RAINY_BOOST
    
    # Month-end payday boost (25-31)
    if date.day >= 25:
        multiplier *= 1.15
    
    # New product launch simulation (first 30 days higher)
    days_since_start = (date - datetime(2025, 1, 1)).days
    if days_since_start < 30:
        multiplier *= 1.2
    
    return multiplier

def generate_dummy_sales_data():
    """Generate realistic dummy sales data for ML training"""
    
    start_date = datetime(2025, 1, 1)
    end_date = datetime(2025, 12, 31)
    dates = pd.date_range(start=start_date, end=end_date, freq='D')
    
    # Select subset of products for this business
    products = PRODUCT_TEMPLATES[:config.DUMMY_PRODUCTS_COUNT]
    
    rows = []
    
    for product in products:
        product_id = f"prod_{product['name'].lower().replace(' ', '_').replace('+', '').replace('.', '')}"
        
        for date in dates:
            # Base daily demand with noise
            base_demand = product['base_daily']
            
            # Apply seasonal multipliers
            seasonal_mult = get_seasonal_multiplier(product, date)
            
            # Random noise (Poisson-like for count data)
            daily_demand = max(0, int(np.random.poisson(base_demand * seasonal_mult)))
            
            # Add some zero-inflation (closed days, stockouts)
            if random.random() < 0.02:  # 2% chance of zero sales (closed/maintenance)
                daily_demand = 0
            
            # Revenue
            daily_revenue = daily_demand * product['base_price']
            
            rows.append({
                'date': date.strftime('%Y-%m-%d'),
                'product_id': product_id,
                'product_name': product['name'],
                'category': product['category'],
                'quantity_sold': daily_demand,
                'unit_price': product['base_price'],
                'revenue': daily_revenue,
                'is_weekend': is_weekend(date),
                'is_ramadhan': is_ramadhan(date),
                'is_rainy': is_rainy_season(date),
                'day_of_week': date.weekday(),
                'day_of_month': date.day,
                'month': date.month,
            })
    
    df = pd.DataFrame(rows)
    return df

def generate_supplier_stock_data():
    """Generate dummy supplier stock data for alert system"""
    
    rows = []
    for i, supplier in enumerate(SUPPLIER_TEMPLATES):
        supplier_id = f"sup_{supplier['name'].lower().replace(' ', '_').replace('.', '')}"
        
        # Generate stock levels for items this supplier provides
        num_items = random.randint(3, 8)
        for j in range(num_items):
            item_name = f"{supplier['category'].title()} Item {j+1}"
            current_stock = random.randint(0, 500)
            min_stock = random.randint(20, 100)
            max_stock = random.randint(500, 2000)
            lead_time_days = random.randint(1, 7)
            
            # Risk level based on stock
            if current_stock <= min_stock:
                risk = "critical"
            elif current_stock <= min_stock * 2:
                risk = "high"
            elif current_stock <= min_stock * 3:
                risk = "medium"
            else:
                risk = "low"
            
            rows.append({
                'supplier_id': supplier_id,
                'supplier_name': supplier['name'],
                'supplier_category': supplier['category'],
                'supplier_reliability': supplier['reliability'],
                'item_name': item_name,
                'current_stock': current_stock,
                'min_stock': min_stock,
                'max_stock': max_stock,
                'lead_time_days': lead_time_days,
                'risk_level': risk,
                'last_updated': datetime.now().strftime('%Y-%m-%d'),
            })
    
    return pd.DataFrame(rows)

def save_dummy_data():
    """Generate and save all dummy data"""
    os.makedirs(config.DATA_DIR, exist_ok=True)
    
    # Sales data
    sales_df = generate_dummy_sales_data()
    sales_path = os.path.join(config.DATA_DIR, 'sample_sales.csv')
    sales_df.to_csv(sales_path, index=False)
    print(f"Generated sales data: {len(sales_df)} rows -> {sales_path}")
    
    # Supplier stock data
    supplier_df = generate_supplier_stock_data()
    supplier_path = os.path.join(config.DATA_DIR, 'supplier_stock.csv')
    supplier_df.to_csv(supplier_path, index=False)
    print(f"Generated supplier data: {len(supplier_df)} rows -> {supplier_path}")
    
    # Summary stats
    print(f"\nSales Summary:")
    print(f"  Date range: {sales_df['date'].min()} to {sales_df['date'].max()}")
    print(f"  Unique products: {sales_df['product_id'].nunique()}")
    print(f"  Total transactions: {sales_df['quantity_sold'].sum()}")
    print(f"  Total revenue: Rp {sales_df['revenue'].sum():,.0f}")
    print(f"  Categories: {sales_df['category'].unique().tolist()}")
    
    return sales_df, supplier_df

if __name__ == "__main__":
    save_dummy_data()