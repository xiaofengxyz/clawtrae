import pandas as pd
import numpy as np
from typing import Dict, List, Tuple, Optional
from scipy import stats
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


def calculate_historical_stats(df: pd.DataFrame, group_cols: List[str], value_col: str = 'late_rate') -> Dict:
    if df.empty:
        return {}
    
    stats_dict = {}
    for group_vals, group_data in df.groupby(group_cols):
        key = tuple(group_vals) if isinstance(group_vals, (list, tuple)) else (group_vals,)
        values = group_data[value_col].dropna()
        if len(values) >= 7:
            stats_dict[key] = {
                'mean': values.mean(),
                'std': values.std(),
                'median': values.median(),
                'p95': values.quantile(0.95),
                'count': len(values)
            }
    return stats_dict


def detect_anomaly_zscore(
    value: float,
    historical_mean: float,
    historical_std: float,
    z_threshold: float = 2.0
) -> AnomalyResult:
    if historical_std == 0 or pd.isna(historical_std):
        return AnomalyResult(
            is_anomaly=False,
            anomaly_score=0,
            explanation='历史数据不足，无法检测异常',
            severity='info',
            threshold=0,
            actual_value=value
        )
    
    z_score = (value - historical_mean) / historical_std
    is_anomaly = z_score > z_threshold
    severity = 'high' if z_score > 3 else 'medium' if z_score > 2 else 'low'
    threshold = historical_mean + z_threshold * historical_std
    
    explanation = (
        f'延迟率 {value:.1%} 显著高于历史平均值 {historical_mean:.1%}，'
        f'Z-score = {z_score:.2f}'
    ) if is_anomaly else f'延迟率 {value:.1%} 在正常范围内'
    
    return AnomalyResult(
        is_anomaly=is_anomaly,
        anomaly_score=z_score,
        explanation=explanation,
        severity=severity,
        threshold=threshold,
        actual_value=value
    )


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
    tier_thresholds: Optional[Dict[str, TierThreshold]] = None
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


def aggregate_by_dimension(df: pd.DataFrame, dimensions: List[str]) -> pd.DataFrame:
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
    df: pd.DataFrame,
    group_by: List[str],
    historical_df: Optional[pd.DataFrame] = None,
    use_zscore: bool = True
) -> pd.DataFrame:
    if df.empty:
        return df
    
    result_df = df.copy()
    
    # 关键修复：当分组维度包含日期时，不使用 Z-score，因为不能用当天数据作为历史数据
    # 或者当没有提供单独的历史数据时，也应该谨慎使用 Z-score
    has_date_in_group = 'date' in group_by
    should_use_zscore = use_zscore and not has_date_in_group
    
    if should_use_zscore and historical_df is not None:
        historical_stats = calculate_historical_stats(historical_df, group_by)
    else:
        historical_stats = {}
    
    anomaly_flags = []
    anomaly_explanations = []
    anomaly_scores = []
    severities = []
    
    for _, row in result_df.iterrows():
        key = tuple(row[col] for col in group_by)
        total_orders = row['total_orders']
        late_rate = row['late_rate']
        
        if should_use_zscore and key in historical_stats:
            stats_info = historical_stats[key]
            anomaly_result = detect_anomaly_zscore(late_rate, stats_info['mean'], stats_info['std'])
        else:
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


def mark_continuous_anomalies(
    df: pd.DataFrame,
    group_by: Optional[List[str]] = None,
    min_continuous: int = 3,
    date_col: str = 'date'
) -> pd.DataFrame:
    if df.empty:
        return df
    
    result_df = df.copy()
    
    if group_by is None:
        group_by = []
    
    if group_by:
        result_df['continuous_anomaly'] = False
        result_df['continuous_streak'] = 0
        
        for group_vals, group_data in result_df.groupby(group_by):
            if date_col in group_data.columns:
                group_data = group_data.sort_values(date_col).copy()
            
            streak = 0
            indices = []
            
            for idx, row in group_data.iterrows():
                if row.get('is_anomaly', False):
                    streak += 1
                else:
                    streak = 0
                indices.append((idx, streak))
            
            for idx, streak in indices:
                result_df.loc[idx, 'continuous_streak'] = streak
                if streak >= min_continuous:
                    result_df.loc[idx, 'continuous_anomaly'] = True
    else:
        sorted_df = result_df.sort_values(date_col).copy() if date_col in result_df.columns else result_df.copy()
        
        streak = 0
        indices = []
        
        for idx, row in sorted_df.iterrows():
            if row.get('is_anomaly', False):
                streak += 1
            else:
                streak = 0
            indices.append((idx, streak))
        
        result_df['continuous_streak'] = 0
        result_df['continuous_anomaly'] = False
        
        for idx, streak in indices:
            result_df.loc[idx, 'continuous_streak'] = streak
            if streak >= min_continuous:
                result_df.loc[idx, 'continuous_anomaly'] = True
    
    return result_df
