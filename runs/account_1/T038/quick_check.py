
import sys
import os

print("=== 快速检查 ===")

try:
    print("1. 导入 data_layer...")
    import data_layer
    print("   ✅ data_layer 导入成功")
except Exception as e:
    print(f"   ❌ 导入失败: {e}")
    sys.exit(1)

try:
    print("2. 导入 computation_layer...")
    import computation_layer
    print("   ✅ computation_layer 导入成功")
except Exception as e:
    print(f"   ❌ 导入失败: {e}")
    sys.exit(1)

try:
    print("3. 导入 data_quality_layer...")
    import data_quality_layer
    print("   ✅ data_quality_layer 导入成功")
except Exception as e:
    print(f"   ❌ 导入失败: {e}")
    sys.exit(1)

print("\n4. 生成测试数据...")
try:
    df = data_layer.generate_sample_fulfillment_data(days=5)
    print(f"   ✅ 数据生成成功，共 {len(df)} 条")
except Exception as e:
    print(f"   ❌ 数据生成失败: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n5. 测试分层阈值...")
try:
    from computation_layer import detect_anomaly_tiered
    result = detect_anomaly_tiered(0.15, 500)
    print(f"   ✅ 分层阈值检测: 异常={result.is_anomaly}, 严重度={result.severity}")
except Exception as e:
    print(f"   ❌ 分层阈值检测失败: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n6. 测试数据质量规则...")
try:
    from data_quality_layer import QualityEngine, get_default_fulfillment_rules
    engine = QualityEngine(get_default_fulfillment_rules())
    summary = engine.run(df)
    print(f"   ✅ 数据质量规则运行: {summary.passed_rules}/{summary.total_rules} 通过")
except Exception as e:
    print(f"   ❌ 数据质量规则运行失败: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n7. 测试坏数据摘要...")
try:
    from data_quality_layer import generate_bad_data_summary
    bad_summary = generate_bad_data_summary(summary)
    print(f"   ✅ 坏数据摘要生成: 总坏数据 {bad_summary.total_bad_records} 条")
except Exception as e:
    print(f"   ❌ 坏数据摘要生成失败: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n8. 测试连续异常标注...")
try:
    from computation_layer import aggregate_by_dimension, detect_anomalies_with_context, mark_continuous_anomalies
    df_agg = aggregate_by_dimension(df, ['date'])
    df_anomalies = detect_anomalies_with_context(df_agg, ['date'], df, use_zscore=False)
    df_with_continuous = mark_continuous_anomalies(df_anomalies)
    print(f"   ✅ 连续异常标注完成: 总异常 {df_with_continuous['is_anomaly'].sum()} 个")
except Exception as e:
    print(f"   ❌ 连续异常标注失败: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n🎉 所有基础功能检查通过！")

