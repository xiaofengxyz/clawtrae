#!/usr/bin/env python
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import sys

sys.path.insert(0, '.')

from data_layer import generate_sample_fulfillment_data
from computation_layer import aggregate_by_dimension, detect_anomalies_with_context

# 创建测试数据
dates = [datetime.now() - timedelta(days=i) for i in range(10)][::-1]
records = []
for date in dates:
    total_orders = 1000
    if (datetime.now() - date).days < 5:
        late_rate = 0.25
    else:
        late_rate = 0.05
    late_orders = int(total_orders * late_rate)
    records.append({
        'date': date.date(),
        'warehouse': 'WH-1',
        'carrier': 'Carrier-1',
        'total_orders': total_orders,
        'late_orders': late_orders,
        'on_time_orders': total_orders - late_orders,
        'late_rate': late_rate
    })

df = pd.DataFrame(records)
df_agg = aggregate_by_dimension(df, ['date'])
df_result = detect_anomalies_with_context(df_agg, ['date'], use_zscore=False)

# 将结果写入文件
with open('test_output.txt', 'w', encoding='utf-8') as f:
    f.write("=== 测试结果 ===\n")
    f.write(df_result.to_string())
    f.write("\n\n=== 异常点 ===\n")
    anomalies = df_result[df_result['is_anomaly']]
    f.write(anomalies.to_string())
    f.write(f"\n\n异常点数: {len(anomalies)}")

print("测试完成，结果已写入 test_output.txt")
