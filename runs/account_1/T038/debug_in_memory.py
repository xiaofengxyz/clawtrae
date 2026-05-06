
# -*- coding: utf-8 -*-
"""调试脚本 - 在内存中运行"""

import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import sys

# 关键函数的简化复制，用于调试
from dataclasses import dataclass


@dataclass
class AnomalyResult:
    is_anomaly: bool
    anomaly_score: float
    explanation: str
    severity: str
    threshold: float
    actual_value: float


@dataclass
class TierThreshold:
    tier: str
    warn_threshold: float
    alert_threshold: float


DEFAULT_TIER_THRESHOLDS = {
    'high_volume': TierThreshold('high_volume', 0.08, 0.15),
    'medium_volume': TierThreshold('medium_volume', 0.10, 0.18),
    'low_volume': TierThreshold('low_volume', 0.12, 0.20)
}


def get_tier_by_volume(total_orders: int) -> str:
    if total_orders >= 500:
        return 'high_volume'
    elif total_orders >= 200:
        return 'medium_volume'
    else:
        return 'low_volume'


def detect_anomaly_tiered(
    value: float,
    total_orders: int,
    tier_thresholds = None
) -> AnomalyResult:
    thresholds = tier_thresholds or DEFAULT_TIER_THRESHOLDS
    tier = get_tier_by_volume(total_orders)
    tier_config = thresholds[tier]
    
    is_anomaly = value > tier_config.warn_threshold
    severity = 'high' if value > tier_config.alert_threshold else 'medium' if value > tier_config.warn_threshold else 'low'
    
    explanation = ''
    if value > tier_config.alert_threshold:
        explanation = (
            f'延迟率 {value:.1%} 超过紧急阈值 {tier_config.alert_threshold:.1%}，'
            f'按 {tier} 级别标准需立即处理'
        )
    elif value > tier_config.warn_threshold:
        explanation = (
            f'延迟率 {value:.1%} 超过警告阈值 {tier_config.warn_threshold:.1%}，'
            f'按 {tier} 级别标准需关注'
        )
    else:
        explanation = f'延迟率 {value:.1%} 正常，按 {tier} 级别标准'
    
    return AnomalyResult(
        is_anomaly=is_anomaly,
        anomaly_score=value / tier_config.warn_threshold,
        explanation=explanation,
        severity=severity,
        threshold=tier_config.warn_threshold,
        actual_value=value
    )


def aggregate_by_dimension(df, dimensions):
    if df.empty:
        return pd.DataFrame()
    
    agg_dict = {
        'total_orders': 'sum',
        'late_orders': 'sum',
        'on_time_orders': 'sum'
    }
    
    result = df.groupby(dimensions).agg(agg_dict).reset_index()
    result['late_rate'] = result['late_orders'] / result['total_orders']
    return result


def detect_anomalies_with_context(
    df,
    group_by,
    historical_df = None,
    use_zscore = True
):
    if df.empty:
        return df
    
    result_df = df.copy()
    
    anomaly_flags = []
    anomaly_explanations = []
    anomaly_scores = []
    severities = []
    
    for idx, row in result_df.iterrows():
        total_orders = row['total_orders']
        late_rate = row['late_rate']
        # 直接使用分层阈值
        anomaly_result = detect_anomaly_tiered(late_rate, total_orders)
        anomaly_flags.append(anomaly_result.is_anomaly)
        anomaly_explanations.append(anomaly_result.explanation)
        anomaly_scores.append(anomaly_result.anomaly_score)
        severities.append(anomaly_result.severity)
    
    result_df['is_anomaly'] = anomaly_flags
    result_df['anomaly_explanation'] = anomaly_explanations
    result_df['anomaly_score'] = anomaly_scores
    result_df['severity'] = severities
    
    return result_df


# 创建测试数据
print("=== 开始调试 ===")
dates = [datetime.now() - timedelta(days=i) for i in range(10)][::-1]
records = []
for date in dates:
    total_orders = 800
    # 最近5天异常
    if (datetime.now() - date).days < 5:
        late_rate = 0.20
    else:
        late_rate = 0.05
    late_orders = int(total_orders * late_rate)
    records.append({
        'date': date.date(),
        'total_orders': total_orders,
        'late_orders': late_orders,
        'on_time_orders': total_orders - late_orders
    })

df_test = pd.DataFrame(records)
print(f"\n测试数据:")
print(df_test)

df_result = detect_anomalies_with_context(df_test, ['date'], use_zscore=False)

print("\n检测结果:")
print(df_result[['date', 'total_orders', 'late_rate', 'is_anomaly', 'severity']])

print(f"\n检测到的异常点数: {df_result['is_anomaly'].sum()}")
print("异常日期:", [str(d) for d in df_result[df_result['is_anomaly']]['date'].tolist()])

print("\n=== 调试结束 ===")
