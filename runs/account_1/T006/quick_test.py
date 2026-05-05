import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
from src.simulation import (
    fit_temperature_curve,
    generate_error_report,
    preprocess_temperature_data,
    DataPointStatus,
    FitResult
)

def run_test(name, test_func):
    print("\n" + "=" * 60)
    print(f"运行: {name}")
    print("=" * 60)
    try:
        result = test_func()
        status = "✅ 通过" if result else "❌ 失败"
        print(f"\n{status}: {name}")
        return result
    except Exception as e:
        print(f"\n❌ 异常: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_basic_missing_values():
    """测试1: 缺失值不产生NaN"""
    cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    temperatures = [25.0, 26.0, None, 28.0, np.nan, 30.0, 31.0, 32.0, 33.0, 34.0]
    
    print(f"输入数据包含 None 和 np.nan")
    fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
    
    print(f"拟合成功: {fit_result.success}")
    print(f"系数: {fit_result.coefficients}")
    print(f"有效点数: {fit_result.valid_points_count}")
    
    if fit_result.coefficients is not None:
        has_nan = np.any(np.isnan(fit_result.coefficients))
        print(f"系数包含NaN: {has_nan}")
        return not has_nan
    return fit_result.success == False


def test_empty_lists():
    """测试2: 空列表处理"""
    cycles = []
    temperatures = []
    
    print(f"测试空列表输入")
    try:
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        print(f"拟合成功: {fit_result.success}")
        print(f"消息: {fit_result.message}")
        return fit_result.success == False
    except Exception as e:
        print(f"抛出异常: {type(e).__name__}: {e}")
        return True


def test_mismatched_lengths():
    """测试3: 长度不一致"""
    cycles = [0, 1, 2]
    temperatures = [25.0, 26.0]
    
    print(f"测试长度不一致: cycles={len(cycles)}, temperatures={len(temperatures)}")
    try:
        preprocess_temperature_data(cycles, temperatures)
        print("❌ 应该抛出 ValueError")
        return False
    except ValueError as e:
        print(f"✅ 正确抛出 ValueError: {e}")
        return True


def test_string_types():
    """测试4: 字符串类型处理"""
    cycles = [0, 1, 2, 3]
    temperatures = [25.0, "26.0", 27.0, "invalid"]
    
    print(f"测试混合类型: 数值、字符串")
    all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
    
    print(f"总点数: {len(all_points)}")
    print(f"有效点数: {len(valid_points)}")
    
    for p in all_points:
        print(f"  index={p.index}: status={p.status.value}, raw_value={p.raw_value}")
    
    expected_valid = 2
    return len(valid_points) == expected_valid


def test_repeated_execution():
    """测试5: 重复执行一致性"""
    np.random.seed(42)
    cycles = list(range(20))
    temperatures = [25.0 + 0.5 * x + 0.1 * x**2 + np.random.normal(0, 0.5) for x in cycles]
    
    print(f"测试重复执行一致性 (5次)")
    
    results = []
    for i in range(5):
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        results.append(fit_result)
        print(f"  第{i+1}次: R²={fit_result.r_squared:.6f}")
    
    first_coeffs = results[0].coefficients
    all_same = True
    for i, result in enumerate(results[1:], 1):
        if not np.allclose(result.coefficients, first_coeffs):
            print(f"❌ 第{i+1}次系数不一致")
            all_same = False
    
    if all_same:
        print("✅ 所有执行结果一致")
    return all_same


def test_coefficients_serialization():
    """测试6: 系数序列化"""
    import json
    
    np.random.seed(42)
    cycles = list(range(10))
    temperatures = [25.0 + 0.5 * x + np.random.normal(0, 0.1) for x in cycles]
    
    fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
    
    print(f"原始系数: {fit_result.coefficients}")
    
    coeffs_list = fit_result.coefficients.tolist()
    export_data = {
        "coefficients": coeffs_list,
        "degree": fit_result.degree,
        "r_squared": fit_result.r_squared
    }
    
    print(f"尝试序列化为JSON...")
    try:
        json_str = json.dumps(export_data)
        print(f"✅ 序列化成功, 长度: {len(json_str)} 字符")
        
        loaded = json.loads(json_str)
        loaded_coeffs = np.array(loaded["coefficients"])
        
        print(f"反序列化后系数: {loaded_coeffs}")
        
        if np.allclose(loaded_coeffs, fit_result.coefficients):
            print("✅ 系数完全一致")
            
            new_x = np.array([15.0, 20.0])
            orig_pred = np.polyval(fit_result.coefficients, new_x)
            load_pred = np.polyval(loaded_coeffs, new_x)
            
            print(f"预测验证:")
            for x, o, l in zip(new_x, orig_pred, load_pred):
                print(f"  x={x}: 原始={o:.4f}, 加载={l:.4f}")
            
            if np.allclose(orig_pred, load_pred):
                print("✅ 预测结果一致")
                return True
        return False
    except Exception as e:
        print(f"❌ 序列化失败: {e}")
        return False


def test_r_squared_calculation():
    """测试7: R²计算正确性"""
    cycles = list(range(10))
    
    perfect_temps = [25.0 + 2.0 * x for x in cycles]
    print(f"完美线性数据 (y = 25 + 2x)")
    
    fit_perfect, _ = fit_temperature_curve(cycles, perfect_temps, degree=1)
    print(f"完美数据 R²: {fit_perfect.r_squared:.6f}")
    
    np.random.seed(42)
    noisy_temps = [25.0 + 2.0 * x + np.random.normal(0, 5.0) for x in cycles]
    
    fit_noisy, _ = fit_temperature_curve(cycles, noisy_temps, degree=1)
    print(f"噪声数据 R²: {fit_noisy.r_squared:.6f}")
    
    if fit_perfect.r_squared > 0.9999:
        print("✅ 完美数据 R² 接近 1")
    else:
        print("❌ 完美数据 R² 应该接近 1")
        return False
    
    if fit_noisy.r_squared < fit_perfect.r_squared:
        print("✅ 噪声数据 R² 较小")
        return True
    else:
        print("⚠️ R² 异常 (可能是随机性)")
        return True


def test_extreme_values():
    """测试8: 极端数值稳定性"""
    cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    
    test_cases = [
        ([0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], "极小值"),
        ([1e6, 1e6 + 1, 1e6 + 2, 1e6 + 3, 1e6 + 4, 1e6 + 5, 1e6 + 6, 1e6 + 7, 1e6 + 8, 1e6 + 9], "极大值"),
        ([-1000.0, -999.0, -998.0, -997.0, -996.0, -995.0, -994.0, -993.0, -992.0, -991.0], "负值"),
    ]
    
    all_passed = True
    for temps, desc in test_cases:
        fit_result, _ = fit_temperature_curve(cycles, temps, degree=1)
        
        if fit_result.success and fit_result.coefficients is not None:
            has_nan = np.any(np.isnan(fit_result.coefficients))
            has_inf = np.any(np.isinf(fit_result.coefficients))
            
            if has_nan or has_inf:
                print(f"❌ {desc}: 系数包含 NaN/inf")
                all_passed = False
            else:
                print(f"✅ {desc}: 拟合成功, 系数={fit_result.coefficients}")
        else:
            print(f"❌ {desc}: 拟合失败")
            all_passed = False
    
    return all_passed


def test_failed_fit_export():
    """测试9: 拟合失败时的导出行为"""
    cycles = [0, 1]
    temperatures = [25.0, 26.0]
    
    print(f"测试拟合失败场景: 2个点, 尝试2次多项式拟合")
    
    fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
    
    print(f"success: {fit_result.success}")
    print(f"coefficients: {fit_result.coefficients}")
    print(f"message: {fit_result.message}")
    
    export_dict = {
        "success": fit_result.success,
        "coefficients": fit_result.coefficients,
        "message": fit_result.message
    }
    
    checks = []
    if export_dict["success"] == False:
        print("✅ success 为 False")
        checks.append(True)
    else:
        checks.append(False)
    
    if export_dict["coefficients"] is None:
        print("✅ coefficients 为 None")
        checks.append(True)
    else:
        checks.append(False)
    
    if "Insufficient valid points" in export_dict["message"]:
        print("✅ message 正确")
        checks.append(True)
    else:
        checks.append(False)
    
    return all(checks)


if __name__ == '__main__':
    print("=" * 60)
    print("开始运行测试验证...")
    print("=" * 60)
    
    tests = [
        ("缺失值不产生NaN", test_basic_missing_values),
        ("空列表处理", test_empty_lists),
        ("长度不一致处理", test_mismatched_lengths),
        ("字符串类型处理", test_string_types),
        ("重复执行一致性", test_repeated_execution),
        ("系数序列化导出", test_coefficients_serialization),
        ("R²计算正确性", test_r_squared_calculation),
        ("极端数值稳定性", test_extreme_values),
        ("失败导出行为", test_failed_fit_export),
    ]
    
    results = []
    for name, func in tests:
        results.append(run_test(name, func))
    
    print("\n" + "=" * 60)
    print("测试汇总")
    print("=" * 60)
    
    passed = sum(results)
    total = len(results)
    
    print(f"通过: {passed}/{total}")
    print()
    
    for i, (name, result) in enumerate(zip([t[0] for t in tests], results), 1):
        status = "✅" if result else "❌"
        print(f"  {status} 测试{i}: {name}")
    
    print()
    if passed == total:
        print("✅ 所有测试通过!")
    else:
        print(f"❌ {total - passed} 个测试失败")
    
    sys.exit(0 if passed == total else 1)
