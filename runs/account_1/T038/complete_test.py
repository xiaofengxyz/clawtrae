#!/usr/bin/env python
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pandas as pd
import numpy as np
from datetime import datetime, timedelta


def print_section(title):
    print("\n" + "=" * 80)
    print(title)
    print("=" * 80)


def test_tiered_thresholds():
    print_section("测试 1: 分层阈值检测")
    
    from computation_layer import detect_anomaly_tiered, get_tier_by_volume, DEFAULT_TIER_THRESHOLDS
    
    test_cases = [
        (0.05, 1000, "正常-高容量"),
        (0.10, 1000, "警告-高容量"),
        (0.20, 1000, "严重-高容量"),
        (0.05, 300, "正常-中容量"),
        (0.12, 300, "警告-中容量"),
        (0.20, 300, "严重-中容量"),
        (0.05, 100, "正常-低容量"),
        (0.15, 100, "警告-低容量"),
        (0.22, 100, "严重-低容量"),
    ]
    
    all_passed = True
    for late_rate, orders, desc in test_cases:
        result = detect_anomaly_tiered(late_rate, orders)
        tier = get_tier_by_volume(orders)
        
        expected_anomaly = late_rate > DEFAULT_TIER_THRESHOLDS[tier].warn_threshold
        expected_severity = ('high' if late_rate > DEFAULT_TIER_THRESHOLDS[tier].alert_threshold 
                           else 'medium' if late_rate > DEFAULT_TIER_THRESHOLDS[tier].warn_threshold 
                           else 'low')
        
        passed = (result.is_anomaly == expected_anomaly and 
                  result.severity == expected_severity)
        
        if passed:
            print(f"✅ {desc}: 延迟率={late_rate:.2%}, 订单量={orders}, 层级={tier}, "
                  f"异常={result.is_anomaly}, 严重度={result.severity}")
        else:
            print(f"❌ {desc}: 延迟率={late_rate:.2%}, 订单量={orders}, 层级={tier}, "
                  f"异常={result.is_anomaly} (期望={expected_anomaly}), "
                  f"严重度={result.severity} (期望={expected_severity})")
            all_passed = False
    
    return all_passed


def test_missing_fields():
    print_section("测试 2: 缺失字段处理")
    
    from data_layer import generate_sample_fulfillment_data
    from computation_layer import aggregate_by_dimension, detect_anomalies_with_context
    
    df_full = generate_sample_fulfillment_data(days=5)
    print(f"完整数据列: {df_full.columns.tolist()}")
    
    all_passed = True
    
    # 测试1: 只按 warehouse
    try:
        df_wh = aggregate_by_dimension(df_full, ['warehouse'])
        df_result_wh = detect_anomalies_with_context(df_wh, ['warehouse'], use_zscore=False)
        print(f"✅ 只按 warehouse 聚合和检测成功，检测到 {df_result_wh['is_anomaly'].sum()} 个异常")
    except Exception as e:
        print(f"❌ 按 warehouse 检测失败: {e}")
        all_passed = False
    
    # 测试2: 只按 carrier
    try:
        df_car = aggregate_by_dimension(df_full, ['carrier'])
        df_result_car = detect_anomalies_with_context(df_car, ['carrier'], use_zscore=False)
        print(f"✅ 只按 carrier 聚合和检测成功，检测到 {df_result_car['is_anomaly'].sum()} 个异常")
    except Exception as e:
        print(f"❌ 按 carrier 检测失败: {e}")
        all_passed = False
    
    # 测试3: 缺失列的情况
    try:
        df_missing = df_full.drop(columns=['late_rate'])
        df_missing_agg = aggregate_by_dimension(df_missing, ['warehouse', 'carrier'])
        # aggregate_by_dimension 会自动重新计算 late_rate
        print(f"✅ 缺失列后聚合成功，包含列: {df_missing_agg.columns.tolist()}")
    except Exception as e:
        print(f"❌ 缺失列处理失败: {e}")
        all_passed = False
    
    return all_passed


def test_continuous_anomaly_marking():
    print_section("测试 3: 连续异常标注")
    
    from data_layer import generate_sample_fulfillment_data
    from computation_layer import aggregate_by_dimension, detect_anomalies_with_context, mark_continuous_anomalies
    
    # 创建带连续异常的数据
    df_raw = generate_sample_fulfillment_data(days=30)
    df_time = aggregate_by_dimension(df_raw, ['date'])
    
    # 先检测异常
    df_result = detect_anomalies_with_context(df_time, ['date'], df_raw, use_zscore=False)
    
    # 模拟一些连续异常
    df_result = df_result.sort_values('date').reset_index(drop=True)
    for i in range(3, 8):
        df_result.loc[i, 'is_anomaly'] = True
    
    # 标记连续异常
    df_with_continuous = mark_continuous_anomalies(df_result, min_continuous=3)
    
    print(f"数据行数: {len(df_with_continuous)}")
    print(f"总异常数: {df_with_continuous['is_anomaly'].sum()}")
    print(f"连续异常数: {df_with_continuous['continuous_anomaly'].sum()}")
    
    if df_with_continuous['continuous_anomaly'].sum() > 0:
        print("\n连续异常详情:")
        continuous_anomalies = df_with_continuous[df_with_continuous['continuous_anomaly']]
        for _, row in continuous_anomalies.iterrows():
            print(f"  日期: {row['date']}, 连续天数: {row['continuous_streak']}, 延迟率: {row['late_rate']:.2%}")
    
    passed = df_with_continuous['continuous_streak'].max() >= 3
    if passed:
        print("\n✅ 连续异常标注测试通过")
    else:
        print("\n❌ 连续异常标注测试失败")
    
    return passed


def test_data_quality_rules():
    print_section("测试 4: 数据质量规则")
    
    from data_layer import generate_sample_fulfillment_data
    from data_quality_layer import (
        QualityEngine,
        get_default_fulfillment_rules,
        RuleStatus,
        RuleSeverity,
        create_not_null_rule,
        create_positive_rule,
        create_range_rule,
        create_rate_between_rule,
        create_allowed_values_rule
    )
    
    # 测试规则创建
    rules = get_default_fulfillment_rules()
    print(f"默认规则数量: {len(rules)}")
    for rule in rules:
        print(f"  - {rule.rule_name} (严重程度: {rule.severity.value})")
    
    # 测试良好数据
    df_good = generate_sample_fulfillment_data()
    engine = QualityEngine(get_default_fulfillment_rules())
    summary_good = engine.run(df_good)
    
    print(f"\n良好数据 - 通过规则: {summary_good.passed_rules}/{summary_good.total_rules}, "
          f"通过率: {summary_good.overall_pass_rate:.1%}")
    
    # 测试坏数据
    df_bad = generate_sample_fulfillment_data().copy()
    df_bad.loc[0, 'total_orders'] = -10
    df_bad.loc[1, 'warehouse'] = np.nan
    df_bad.loc[2, 'warehouse'] = 'WH-999'
    df_bad.loc[3, 'late_orders'] = 1000
    df_bad.loc[3, 'total_orders'] = 100
    df_bad.loc[4, 'late_rate'] = 1.5
    
    summary_bad = engine.run(df_bad)
    
    print(f"坏数据 - 通过规则: {summary_bad.passed_rules}/{summary_bad.total_rules}, "
          f"失败规则: {summary_bad.failed_rules}, "
          f"坏数据条数: {summary_bad.total_bad_records}")
    
    for result in summary_bad.results:
        if result.status == RuleStatus.FAIL:
            print(f"  ❌ {result.rule_name}: {result.bad_count} 条坏数据")
    
    passed = summary_bad.failed_rules >= 1
    return passed


def test_bad_data_summary():
    print_section("测试 5: 坏数据摘要")
    
    from data_layer import generate_sample_fulfillment_data
    from data_quality_layer import (
        QualityEngine,
        get_default_fulfillment_rules,
        generate_bad_data_summary,
        print_bad_data_summary
    )
    
    df_bad = generate_sample_fulfillment_data().copy()
    df_bad.loc[0:5, 'total_orders'] = -10
    df_bad.loc[6:10, 'warehouse'] = np.nan
    df_bad.loc[11:15, 'warehouse'] = 'WH-999'
    df_bad.loc[16:20, 'late_orders'] = 1000
    df_bad.loc[16:20, 'total_orders'] = 100
    
    engine = QualityEngine(get_default_fulfillment_rules())
    summary = engine.run(df_bad)
    
    bad_data_summary = generate_bad_data_summary(summary)
    print_bad_data_summary(bad_data_summary)
    
    passed = (bad_data_summary.total_bad_records > 0 and 
              len(bad_data_summary.bad_by_rule) > 0)
    
    if passed:
        print("\n✅ 坏数据摘要测试通过")
    else:
        print("\n❌ 坏数据摘要测试失败")
    
    return passed


def main():
    print_section("开始完整测试套件")
    print(f"运行时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    
    tests = [
        ("分层阈值", test_tiered_thresholds),
        ("缺失字段", test_missing_fields),
        ("连续异常标注", test_continuous_anomaly_marking),
        ("数据质量规则", test_data_quality_rules),
        ("坏数据摘要", test_bad_data_summary)
    ]
    
    results = {}
    all_passed = True
    
    for name, test_func in tests:
        try:
            results[name] = test_func()
            if not results[name]:
                all_passed = False
        except Exception as e:
            print(f"\n❌ {name} 测试执行异常: {e}")
            import traceback
            traceback.print_exc()
            results[name] = False
            all_passed = False
    
    print_section("测试汇总结果")
    for name, passed in results.items():
        status = "✅ 通过" if passed else "❌ 失败"
        print(f"{name}: {status}")
    
    passed_count = sum(1 for v in results.values() if v)
    total_count = len(results)
    
    print_section("最终结果")
    print(f"总计: {passed_count}/{total_count} 个测试通过")
    
    if all_passed:
        print("\n🎉 所有测试通过！")
        return 0
    else:
        print(f"\n⚠️  有 {total_count - passed_count} 个测试失败")
        return 1


if __name__ == "__main__":
    exit_code = main()
    sys.exit(exit_code)
