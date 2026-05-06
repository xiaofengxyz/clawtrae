import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import pandas as pd
import numpy as np

from data_layer import generate_sample_fulfillment_data
from data_quality_layer import (
    QualityEngine,
    get_default_fulfillment_rules,
    RuleStatus,
    RuleSeverity,
    create_not_null_rule,
    create_positive_rule,
    create_range_rule,
    create_rate_between_rule
)


def log(message):
    print(f"[测试] {message}")


def test_rule_creation():
    log("=== 测试规则创建 ===")
    
    rules = get_default_fulfillment_rules()
    log(f"默认规则数量: {len(rules)}")
    
    assert len(rules) >= 1, "应至少包含一条默认规则"
    
    for rule in rules:
        log(f"  - {rule.rule_name} ({rule.rule_id}, 严重程度: {rule.severity.value}")
    
    log("✅ 规则创建测试通过\n")
    return True


def test_engine_run_on_good_data():
    log("=== 测试良好数据 ===")
    
    df = generate_sample_fulfillment_data()
    engine = QualityEngine(get_default_fulfillment_rules())
    summary = engine.run(df)
    
    log(f"总规则数: {summary.total_rules}")
    log(f"通过规则: {summary.passed_rules}")
    log(f"失败规则: {summary.failed_rules}")
    log(f"总通过率: {summary.overall_pass_rate:.1%}")
    
    assert summary.total_rules == summary.passed_rules, "良好数据应全部通过"
    log("✅ 良好数据测试通过\n")
    return True


def test_engine_run_on_bad_data():
    log("=== 测试坏数据 ===")
    
    df = generate_sample_fulfillment_data()
    
    # 制造一些坏数据
    df.loc[0, 'total_orders'] = -10
    df.loc[1, 'warehouse'] = np.nan
    df.loc[2, 'warehouse'] = 'WH-999'
    df.loc[3, 'late_orders'] = 1000
    df.loc[3, 'total_orders'] = 100
    
    engine = QualityEngine(get_default_fulfillment_rules())
    summary = engine.run(df)
    
    log(f"总规则数: {summary.total_rules}")
    log(f"通过规则: {summary.passed_rules}")
    log(f"失败规则: {summary.failed_rules}")
    log(f"总通过率: {summary.overall_pass_rate:.1%}")
    log(f"坏数据总条数: {summary.total_bad_records}")
    
    assert summary.failed_rules >= 1, "制造的坏数据应触发规则失败"
    
    for result in summary.results:
        if result.status == RuleStatus.FAIL:
            log(f"  - 失败规则: {result.rule_name}, 坏数据: {result.bad_count}")
    
    log("✅ 坏数据测试通过\n")
    return True


def test_not_null_rule():
    log("=== 测试非空规则 ===")
    
    df = pd.DataFrame({
        'col1': [1, 2, np.nan, 4],
        'col2': ['a', 'b', 'c', 'd']
    })
    
    rule = create_not_null_rule('col1')
    result = rule.run(df)
    
    log(f"总条数: {result.total_count}")
    log(f"坏数据: {result.bad_count}")
    log(f"状态: {result.status.value}")
    
    assert result.bad_count == 1
    assert result.status == RuleStatus.FAIL
    
    rule2 = create_not_null_rule('col2')
    result2 = rule2.run(df)
    
    assert result2.bad_count == 0
    assert result2.status == RuleStatus.PASS
    
    log("✅ 非空规则测试通过\n")
    return True


def test_positive_rule():
    log("=== 测试正值规则 ===")
    
    df = pd.DataFrame({
        'value': [1, 2, -3, 4, 0]
    })
    
    rule = create_positive_rule('value')
    result = rule.run(df)
    
    log(f"总条数: {result.total_count}")
    log(f"坏数据: {result.bad_count}")
    
    assert result.bad_count == 2
    
    log("✅ 正值规则测试通过\n")
    return True


def test_range_rule():
    log("=== 测试范围规则 ===")
    
    df = pd.DataFrame({
        'value': [0, 0.5, 1, 1.5, -0.5]
    })
    
    rule = create_range_rule('value', 0.0, 1.0)
    result = rule.run(df)
    
    log(f"总条数: {result.total_count}")
    log(f"坏数据: {result.bad_count}")
    
    assert result.bad_count == 2
    
    log("✅ 范围规则测试通过\n")
    return True


def test_rate_rule():
    log("=== 测试比例规则 ===")
    
    df = pd.DataFrame({
        'numerator': [10, 20, 30],
        'denominator': [20, 20, 20]
    })
    
    rule = create_rate_between_rule('numerator', 'denominator')
    result = rule.run(df)
    
    log(f"总条数: {result.total_count}")
    log(f"坏数据: {result.bad_count}")
    
    assert result.bad_count == 1
    
    log("✅ 比例规则测试通过\n")
    return True


def run_all_tests():
    log("开始数据质量模块测试\n")
    
    tests = [
        test_rule_creation,
        test_engine_run_on_good_data,
        test_not_null_rule,
        test_positive_rule,
        test_range_rule,
        test_rate_rule,
        test_engine_run_on_bad_data
    ]
    
    passed = 0
    failed = 0
    
    for test_func in tests:
        try:
            if test_func():
                passed += 1
            else:
                failed += 1
        except Exception as e:
            failed += 1
            print(f"\n❌ {test_func.__name__} 执行异常: {e}")
            import traceback
            traceback.print_exc()
            print()
    
    log("=" * 60)
    log(f"测试结果: {passed}/{len(tests)} 个通过, {failed}/{len(tests)} 个失败")
    log("=" * 60)
    
    if failed == 0:
        log("\n🎉 所有测试通过！")
        return 0
    else:
        log(f"\n⚠️  有 {failed} 个测试失败")
        return 1


if __name__ == "__main__":
    exit_code = run_all_tests()
    sys.exit(exit_code)
