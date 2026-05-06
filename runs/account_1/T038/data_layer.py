import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Optional, Dict, List


def generate_sample_fulfillment_data(days: int = 30, num_warehouses: int = 3, num_carriers: int = 4) -> pd.DataFrame:
    np.random.seed(42)
    dates = [datetime.now() - timedelta(days=i) for i in range(days)][::-1]
    warehouses = [f'WH-{i+1}' for i in range(num_warehouses)]
    carriers = [f'Carrier-{i+1}' for i in range(num_carriers)]
    
    records = []
    for date in dates:
        for warehouse in warehouses:
            for carrier in carriers:
                total_orders = np.random.randint(50, 200)
                late_base_rate = 0.05 + 0.02 * warehouses.index(warehouse) + 0.01 * carriers.index(carrier)
                
                if warehouse == 'WH-2' and date > datetime.now() - timedelta(days=10):
                    late_base_rate += 0.15
                if carrier == 'Carrier-3' and date > datetime.now() - timedelta(days=7):
                    late_base_rate += 0.10
                
                late_orders = np.random.binomial(total_orders, min(late_base_rate, 0.5))
                on_time_orders = total_orders - late_orders
                
                records.append({
                    'date': date.date(),
                    'warehouse': warehouse,
                    'carrier': carrier,
                    'total_orders': total_orders,
                    'late_orders': late_orders,
                    'on_time_orders': on_time_orders,
                    'late_rate': late_orders / total_orders if total_orders > 0 else 0
                })
    
    return pd.DataFrame(records)


def load_events(path: str) -> pd.DataFrame:
    try:
        df = pd.read_csv(path)
        if 'date' in df.columns:
            df['date'] = pd.to_datetime(df['date']).dt.date
        return df
    except FileNotFoundError:
        return pd.DataFrame()
