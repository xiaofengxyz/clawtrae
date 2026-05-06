#!/usr/bin/env python
import pandas as pd
import numpy as np
from datetime import datetime, timedelta

from data_layer import generate_sample_fulfillment_data
from computation_layer import calculate_historical_stats, aggregate_by_dimension, detect_anomalies_with_context

print("=" * 80)
print("详细分析问题2：连续异常点检测")
print("=" * 80)

# 创建连续异常点的数据
dates = [datetime.now() - timedelta(days=i) for i in range(15)][::-1]
records = []
for date in dates:
    for warehouse in ['WH-1', 'WH-2']:
        for carrier in ['Carrier-1', 'Carrier-2']:
            total_orders = np.random.randint(200, 400)
            # 前5天正常，后10天异常（连续10个异常点）
            if (datetime.now() - date).days < 10:
                late_rate = 0.20  # 高延迟率
            else:
                late_rate = 0.05  # 正常延迟率
            late_orders = int(total_orders * late_rate)
            records.append({
                'date': date.date(),
                'warehouse': warehouse,
                'carrier': carrier,
                'total_orders': total_orders,
                'late_orders': late_orders,
                'on_time_orders': total_orders - late_orders,
                'late_rate': late_rate
            })

df_full = pd.DataFrame(records)
print(f"\n原始数据行数: {len(df_full)}")

# 1. 按日期聚合
df_agg_date = aggregate_by_dimension(df_full, ['date'])
print(f"\n按日期聚合后行数: {len(df_agg_date)}")
print("按日期聚合数据:")
print(df_agg_date[['date', 'total_orders', 'late_rate']])

# 2. 计算历史统计 - 使用全量数据（注意 group_by=['date']
print(f"\n尝试用 group_by=['date'] 计算历史统计:")
stats_date = calculate_historical_stats(df_full, ['date'])
print(f"历史统计字典键数量: {len(stats_date)}")
print(f"历史统计键: {list(stats_date.keys())[:5]}")

# 3. 使用Z-score检测
print("\n用 group_by=['date'] 和 Z-score 检测:")
df_result_zscore = detect_anomalies_with_context(df_agg_date, ['date'], df_full, use_zscore=True)
anomalies_zscore = df_result_zscore[df_result_zscore['is_anomaly']]
print(f"Z-score检测到的异常点数: {len(anomalies_zscore)}")
print(f"Z-score异常点日期: {anomalies_zscore['date'].tolist()}")

# 4. 用分层阈值检测
print("\n用分层阈值检测:")
df_result_tiered = detect_anomalies_with_context(df_agg_date, ['date'], df_full, use_zscore=False)
anomalies_tiered = df_result_tiered[df_result_tiered['is_anomaly']]
print(f"分层阈值检测到的异常点数: {len(anomalies_tiered)}")
print(f"分层阈值异常点日期: {anomalies_tiered['date'].tolist()}")

print("\n" + "=" * 80)
print("分层阈值检测结果详情:")
print(df_result_tiered[['date', 'total_orders', 'late_rate', 'is_anomaly', 'severity', 'anomaly_explanation']])

# 测试按 warehouse+carrier+date 聚合:
print("\n" + "=" * 80)
print("测试按 warehouse+carrier+date 聚合:")
df_agg_full = aggregate_by_dimension(df_full, ['date', 'warehouse', 'carrier'])
df_result_full = detect_anomalies_with_context(df_agg_full, ['date', 'warehouse', 'carrier'], df_full, use_zscore=False)
anomalies_full = df_result_full[df_result_full['is_anomaly']]
print(f"检测到的异常点数: {len(anomalies_full)}")
