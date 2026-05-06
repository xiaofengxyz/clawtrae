#!/usr/bin/env python
import pandas as pd
import numpy as np
from datetime import datetime, timedelta

from data_layer import generate_sample_fulfillment_data
from computation_layer import aggregate_by_dimension, detect_anomalies_with_context
from visualization_layer import create_late_rate_timeseries

print("=" * 60)
print("问题1：测试缺失承运商字段的情况")
print("=" * 60)

# 创建没有carrier字段的数据
df_no_carrier = generate_sample_fulfillment_data(days=10)
df_no_carrier = df_no_carrier.drop(columns=['carrier'])
print(f"数据列: {df_no_carrier.columns.tolist()}")

try:
    df_aggregated = aggregate_by_dimension(df_no_carrier, ['date', 'warehouse'])
    print(f"聚合成功，行数: {len(df_aggregated)}")
    
    df_result = detect_anomalies_with_context(df_aggregated, ['date', 'warehouse'], use_zscore=False)
    print(f"异常检测成功，结果列: {df_result.columns.tolist()}")
except Exception as e:
    print(f"❌ 错误: {type(e).__name__}: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 60)
print("问题2：测试连续异常点标注")
print("=" * 60)

# 创建连续异常点的数据
dates = [datetime.now() - timedelta(days=i) for i in range(15)][::-1]
records = []
for date in dates:
    total_orders = 300
    # 前5天正常，后10天异常（连续10个异常点）
    if (datetime.now() - date).days < 10:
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

df_continuous = pd.DataFrame(records)
print(f"数据行数: {len(df_continuous)}")
print(f"日期范围: {df_continuous['date'].min()} 到 {df_continuous['date'].max()}")

df_aggregated_continuous = aggregate_by_dimension(df_continuous, ['date'])
df_result_continuous = detect_anomalies_with_context(df_aggregated_continuous, ['date'], use_zscore=False)

print("\n检测到的异常点:")
anomalies = df_result_continuous[df_result_continuous['is_anomaly']]
print(f"异常点数: {len(anomalies)}")
print(f"异常点日期: {anomalies['date'].tolist()}")

# 检查时间序列图表的创建
fig = create_late_rate_timeseries(df_result_continuous)
print(f"\n时间序列图表创建成功，轨迹数: {len(fig.data)}")
for i, trace in enumerate(fig.data):
    print(f"  轨迹{i}: 名称={trace.name}, 数据点数={len(trace.x)}")
