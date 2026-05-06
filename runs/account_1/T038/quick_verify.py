import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

print("===== 数据质量模块快速验证 =====")
print()

try:
    from data_quality_layer import QualityEngine, get_default_fulfillment_rules
    from data_layer import generate_sample_fulfillment_data
    print("✅ 模块导入成功")
except Exception as e:
    print(f"❌ 模块导入失败: {e}")
    sys.exit(1)

try:
    df = generate_sample_fulfillment_data()
    print(f"✅ 数据生成成功: {len(df)} 条记录")
except Exception as e:
    print(f"❌ 数据生成失败: {e}")
    sys.exit(1)

try:
    engine = QualityEngine(get_default_fulfillment_rules())
    summary = engine.run(df)
    print(f"✅ 规则引擎运行成功")
    print(f"   - 总规则数: {summary.total_rules}")
    print(f"   - 通过规则: {summary.passed_rules}")
    print(f"   - 失败规则: {summary.failed_rules}")
    print(f"   - 总通过率: {summary.overall_pass_rate:.1%}")
except Exception as e:
    print(f"❌ 规则引擎运行失败: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print()
print("===== 验证成功！数据质量模块工作正常 =====")
print()
print("要运行数据质量看板, 请执行: python data_quality_app.py")
print()
