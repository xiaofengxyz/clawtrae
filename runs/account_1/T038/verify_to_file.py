import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

output_file = "quality_verify_result.txt"

with open(output_file, "w", encoding="utf-8") as f:
    f.write("===== 数据质量模块快速验证 =====\n\n")
    
    try:
        from data_quality_layer import QualityEngine, get_default_fulfillment_rules
        from data_layer import generate_sample_fulfillment_data
        f.write("✅ 模块导入成功\n")
    except Exception as e:
        f.write(f"❌ 模块导入失败: {e}\n")
        import traceback
        traceback.print_exc(file=f)
        sys.exit(1)
    
    try:
        df = generate_sample_fulfillment_data()
        f.write(f"✅ 数据生成成功: {len(df)} 条记录\n")
    except Exception as e:
        f.write(f"❌ 数据生成失败: {e}\n")
        import traceback
        traceback.print_exc(file=f)
        sys.exit(1)
    
    try:
        engine = QualityEngine(get_default_fulfillment_rules())
        summary = engine.run(df)
        f.write(f"✅ 规则引擎运行成功\n")
        f.write(f"   - 总规则数: {summary.total_rules}\n")
        f.write(f"   - 通过规则: {summary.passed_rules}\n")
        f.write(f"   - 失败规则: {summary.failed_rules}\n")
        f.write(f"   - 总通过率: {summary.overall_pass_rate:.1%}\n")
        f.write(f"   - 总坏数据: {summary.total_bad_records}\n")
        f.write("\n各规则详情:\n")
        for result in summary.results:
            f.write(f"  - {result.rule_name}: {result.status.value}, 通过率 {result.pass_rate:.1%}\n")
    except Exception as e:
        f.write(f"❌ 规则引擎运行失败: {e}\n")
        import traceback
        traceback.print_exc(file=f)
        sys.exit(1)
    
    f.write("\n===== 验证成功！数据质量模块工作正常 =====\n")
    f.write("\n要运行数据质量看板, 请执行: python data_quality_app.py\n")

print(f"验证完成！结果已保存到 {output_file}")
