import pandas as pd
import numpy as np
from datetime import datetime, timedelta

from computation_layer import (
    AnomalyResult,
    TierThreshold,
    DEFAULT_TIER_THRESHOLDS,
    calculate_historical_stats,
    detect_anomaly_zscore,
    detect_anomaly_tiered,
    get_tier_by_volume,
    aggregate_by_dimension,
    detect_anomalies_with_context
)
from data_layer import generate_sample_fulfillment_data
from visualization_layer import create_empty_figure, create_summary_cards


def test_summarize_kpis_counts_rows():
    from app import summarize_kpis
    assert summarize_kpis(pd.DataFrame([{'late': False}]))['rows'] == 1


def test_generate_sample_data():
    df = generate_sample_fulfillment_data(days=10)
    assert not df.empty
    assert 'date' in df.columns
    assert 'warehouse' in df.columns
    assert 'carrier' in df.columns
    assert 'late_rate' in df.columns


def test_get_tier_by_volume():
    assert get_tier_by_volume(1000) == 'high_volume'
    assert get_tier_by_volume(500) == 'high_volume'
    assert get_tier_by_volume(300) == 'medium_volume'
    assert get_tier_by_volume(200) == 'medium_volume'
    assert get_tier_by_volume(100) == 'low_volume'


def test_detect_anomaly_zscore_normal():
    result = detect_anomaly_zscore(0.05, 0.05, 0.01)
    assert not result.is_anomaly
    assert result.severity == 'low'


def test_detect_anomaly_zscore_anomaly():
    result = detect_anomaly_zscore(0.10, 0.05, 0.02)
    assert result.is_anomaly
    assert result.severity == 'medium'
    assert '显著高于' in result.explanation


def test_detect_anomaly_zscore_insufficient_data():
    result = detect_anomaly_zscore(0.10, 0.05, 0)
    assert not result.is_anomaly
    assert '历史数据不足' in result.explanation


def test_detect_anomaly_tiered_normal():
    result = detect_anomaly_tiered(0.05, 1000)
    assert not result.is_anomaly


def test_detect_anomaly_tiered_warning():
    result = detect_anomaly_tiered(0.09, 1000)
    assert result.is_anomaly
    assert result.severity == 'medium'


def test_detect_anomaly_tiered_alert():
    result = detect_anomaly_tiered(0.16, 1000)
    assert result.is_anomaly
    assert result.severity == 'high'
    assert '立即处理' in result.explanation


def test_calculate_historical_stats():
    dates = [datetime.now() - timedelta(days=i) for i in range(10)]
    df = pd.DataFrame({
        'date': dates,
        'warehouse': ['WH-1'] * 10,
        'late_rate': [0.05, 0.06, 0.04, 0.05, 0.06, 0.05, 0.04, 0.05, 0.06, 0.05]
    })
    stats = calculate_historical_stats(df, ['warehouse'])
    assert ('WH-1',) in stats
    assert 'mean' in stats[('WH-1',)]
    assert 'std' in stats[('WH-1',)]


def test_calculate_historical_stats_empty():
    stats = calculate_historical_stats(pd.DataFrame(), ['warehouse'])
    assert stats == {}


def test_calculate_historical_stats_insufficient_days():
    dates = [datetime.now() - timedelta(days=i) for i in range(5)]
    df = pd.DataFrame({
        'date': dates,
        'warehouse': ['WH-1'] * 5,
        'late_rate': [0.05] * 5
    })
    stats = calculate_historical_stats(df, ['warehouse'])
    assert stats == {}


def test_aggregate_by_dimension():
    df = pd.DataFrame({
        'warehouse': ['WH-1', 'WH-1', 'WH-2'],
        'carrier': ['C1', 'C2', 'C1'],
        'total_orders': [100, 200, 300],
        'late_orders': [5, 20, 60],
        'on_time_orders': [95, 180, 240]
    })
    result = aggregate_by_dimension(df, ['warehouse'])
    assert len(result) == 2
    assert 'late_rate' in result.columns
    assert result[result['warehouse'] == 'WH-2']['late_rate'].iloc[0] == 0.2


def test_aggregate_by_dimension_empty():
    result = aggregate_by_dimension(pd.DataFrame(), ['warehouse'])
    assert result.empty


def test_detect_anomalies_with_context():
    df = pd.DataFrame({
        'warehouse': ['WH-1', 'WH-2', 'WH-3'],
        'total_orders': [1000, 500, 200],
        'late_orders': [200, 100, 50],
        'on_time_orders': [800, 400, 150],
        'late_rate': [0.20, 0.20, 0.25]
    })
    result = detect_anomalies_with_context(df, ['warehouse'], use_zscore=False)
    assert 'is_anomaly' in result.columns
    assert 'anomaly_explanation' in result.columns
    assert 'severity' in result.columns


def test_detect_anomalies_with_context_empty():
    result = detect_anomalies_with_context(pd.DataFrame(), ['warehouse'])
    assert result.empty


def test_create_empty_figure():
    fig = create_empty_figure("测试空状态")
    assert fig is not None
    assert len(fig.layout.annotations) == 1


def test_create_summary_cards():
    df = pd.DataFrame({
        'total_orders': [100, 200, 300],
        'late_orders': [5, 20, 60],
        'on_time_orders': [95, 180, 240],
        'late_rate': [0.05, 0.10, 0.20],
        'is_anomaly': [False, True, True]
    })
    summary = create_summary_cards(df)
    assert summary['total_orders'] == 600
    assert summary['late_rate'] == 85 / 600
    assert summary['anomaly_count'] == 2
    assert summary['avg_late_rate'] == (0.05 + 0.10 + 0.20) / 3


def test_create_summary_cards_empty():
    summary = create_summary_cards(pd.DataFrame())
    assert summary['total_orders'] == 0
    assert summary['late_rate'] == 0
    assert summary['anomaly_count'] == 0
