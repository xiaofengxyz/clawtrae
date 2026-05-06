#!/usr/bin/env python3
"""
简单测试脚本 - 输出到文件
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / 'src'))

import numpy as np
from battery_simulator import (
    DegradationModel, TemperatureFitter, ErrorReport, ParameterExporter,
    IntervalStatus
)
import tempfile
import shutil
import json
import csv

output_lines = []

def log(msg):
    output_lines.append(str(msg))
    print(msg)

def test_missing_value_boundary():
    """测试缺失值处理边界"""
    log("\n" + "=" * 60)
    log("测试缺失值处理边界")
    log("=" * 60)
    
    all_passed = True
    
    model = DegradationModel()
    cycles = np.linspace(0, 1000, 20)
    cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
    
    # 测试1: 循环次数中的 NaN
    log("\n1. 测试循环次数中的 NaN")
    cycles_with_nan = cycles.copy()
    cycles_with_nan[5] = np.nan
    try:
        model.fit(cycles_with_nan, cap)
        log("   FAIL: 未检测到 NaN")
        all_passed = False
    except ValueError as e:
        log(f"   PASS: 检测到 NaN - {e}")
    
    # 测试2: 循环次数中的 inf
    log("\n2. 测试循环次数中的 inf")
    cycles_with_inf = cycles.copy()
    cycles_with_inf[5] = np.inf
    try:
        model.fit(cycles_with_inf, cap)
        log("   FAIL: 未检测到 inf")
        all_passed = False
    except ValueError as e:
        log(f"   PASS: 检测到 inf - {e}")
    
    # 测试3: 容量全部为 NaN
    log("\n3. 测试容量全部为 NaN")
    all_nan_cap = np.full_like(cycles, np.nan)
    try:
        model.fit(cycles, all_nan_cap)
        log("   FAIL: 未检测到全部 NaN")
        all_passed = False
    except ValueError as e:
        log(f"   PASS: 检测到全部 NaN - {e}")
    
    # 测试4: 空数组
    log("\n4. 测试空数组")
    try:
        model.fit(np.array([]), np.array([]))
        log("   FAIL: 未检测到空数组")
        all_passed = False
    except ValueError as e:
        log(f"   PASS: 检测到空数组 - {e}")
    
    # 测试5: 最小数据点(3个)
    log("\n5. 测试最小数据点(3个)")
    min_cycles = np.array([0, 500, 1000])
    min_cap = 0.3 * np.exp(-0.001 * min_cycles) + 0.7
    try:
        params = model.fit(min_cycles, min_cap)
        log(f"   PASS: 拟合成功 - 参数: {params}")
    except Exception as e:
        log(f"   FAIL: 拟合失败 - {e}")
        all_passed = False
    
    # 测试6: 数据点不足(2个)
    log("\n6. 测试数据点不足(2个)")
    try:
        model.fit([0, 100], [1.0, 0.99])
        log("   FAIL: 未检测到数据点不足")
        all_passed = False
    except ValueError as e:
        log(f"   PASS: 检测到数据点不足 - {e}")
    
    # 测试7: TemperatureFitter 中循环次数含 NaN
    log("\n7. 测试 TemperatureFitter 中循环次数含 NaN")
    fitter = TemperatureFitter()
    cycles_with_nan = cycles.copy()
    cycles_with_nan[5] = np.nan
    fitter.add_temperature_interval('测试', 0, 25, cycles_with_nan, cap)
    interval = fitter.get_temperature_interval('测试')
    if interval.status == IntervalStatus.INVALID_DATA:
        log(f"   PASS: 状态为 INVALID_DATA - {interval.error_message}")
    else:
        log(f"   FAIL: 状态不正确 - {interval.status}")
        all_passed = False
    
    return all_passed


def test_fitting_stability():
    """测试拟合稳定性"""
    log("\n" + "=" * 60)
    log("测试拟合稳定性")
    log("=" * 60)
    
    all_passed = True
    
    np.random.seed(42)
    cycles = np.linspace(0, 1000, 50)
    true_cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
    noisy_cap = true_cap + np.random.normal(0, 0.005, size=len(cycles))
    
    # 测试1: 多次运行一致性
    log("\n1. 测试多次运行一致性")
    params_list = []
    for i in range(5):
        m = DegradationModel()
        p = m.fit(cycles, noisy_cap)
        params_list.append(p)
        log(f"   运行 {i+1}: {p}")
    
    params_array = np.array(params_list)
    std_devs = np.std(params_array, axis=0)
    log(f"   参数标准差: {std_devs}")
    if np.all(std_devs < 0.0001):
        log("   PASS: 多次运行结果一致")
    else:
        log("   WARNING: 多次运行结果有差异")
    
    # 测试2: 低噪声稳定性
    log("\n2. 测试低噪声稳定性")
    np.random.seed(42)
    low_noise_cap = true_cap + np.random.normal(0, 0.001, size=len(cycles))
    m = DegradationModel()
    params = m.fit(cycles, low_noise_cap)
    pred = m.predict(cycles)
    r2 = 1 - np.sum((low_noise_cap - pred)**2) / np.sum((low_noise_cap - np.mean(low_noise_cap))**2)
    log(f"   参数: {params}")
    log(f"   R²: {r2}")
    if r2 > 0.95:
        log("   PASS: R² > 0.95")
    else:
        log("   FAIL: R² 过低")
        all_passed = False
    
    # 测试3: 不同模型类型
    log("\n3. 测试不同模型类型")
    model_configs = [
        ('exponential', 0.3 * np.exp(-0.001 * cycles) + 0.7, 3),
        ('power_law', 0.3 * np.power(cycles + 1, -0.5) + 0.7, 3),
        ('double_exponential', 0.2 * np.exp(-0.01 * cycles) + 0.1 * np.exp(-0.001 * cycles) + 0.7, 5),
    ]
    
    for model_type, test_cap, expected_params in model_configs:
        try:
            m = DegradationModel(model_type=model_type)
            params = m.fit(cycles, test_cap + np.random.normal(0, 0.005, size=len(cycles)))
            if len(params) == expected_params and not np.any(np.isnan(params)):
                log(f"   PASS: {model_type} - 参数: {params}")
            else:
                log(f"   FAIL: {model_type} - 参数异常: {params}")
                all_passed = False
        except Exception as e:
            log(f"   FAIL: {model_type} - 异常: {e}")
            all_passed = False
    
    # 测试4: 拟合结果无 NaN/inf
    log("\n4. 测试拟合结果无 NaN/inf")
    m = DegradationModel()
    params = m.fit(cycles, noisy_cap)
    if not np.any(np.isnan(params)) and not np.any(np.isinf(params)):
        log(f"   PASS: 参数无 NaN/inf")
    else:
        log(f"   FAIL: 参数包含 NaN/inf")
        all_passed = False
    
    param_errors = m.get_param_errors()
    if not np.any(np.isnan(param_errors)) and not np.any(np.isinf(param_errors)):
        log(f"   PASS: 参数误差无 NaN/inf")
    else:
        log(f"   FAIL: 参数误差包含 NaN/inf")
        all_passed = False
    
    predictions = m.predict(cycles)
    if not np.any(np.isnan(predictions)) and not np.any(np.isinf(predictions)):
        log(f"   PASS: 预测结果无 NaN/inf")
    else:
        log(f"   FAIL: 预测结果包含 NaN/inf")
        all_passed = False
    
    return all_passed


def test_parameter_export():
    """测试参数导出"""
    log("\n" + "=" * 60)
    log("测试参数导出")
    log("=" * 60)
    
    all_passed = True
    
    temp_dir = tempfile.mkdtemp()
    try:
        # 创建测试数据
        np.random.seed(42)
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        capacities = 0.3 * np.exp(-0.001 * cycles) + 0.7 + np.random.normal(0, 0.01, size=20)
        
        fitter.add_temperature_interval('正常区间', 0.0, 25.0, cycles, capacities)
        fitter.fit_all_intervals()
        
        error_report = ErrorReport(fitter=fitter)
        error_report.calculate_all_intervals()
        
        # 测试1: 导出为字典
        log("\n1. 测试导出为字典")
        exporter = ParameterExporter(fitter=fitter, error_report=error_report)
        result = exporter.export_to_dict()
        
        if 'version' in result:
            log("   PASS: version 字段")
        else:
            log("   FAIL: version 字段")
            all_passed = False
        
        if 'model_info' in result:
            log("   PASS: model_info 字段")
        else:
            log("   FAIL: model_info 字段")
            all_passed = False
        
        if 'error_metrics' in result:
            log("   PASS: error_metrics 字段")
        else:
            log("   FAIL: error_metrics 字段")
            all_passed = False
        
        # 测试2: 导出为 JSON
        log("\n2. 测试导出为 JSON")
        json_path = Path(temp_dir) / 'test.json'
        exporter.export_to_json(str(json_path))
        
        if json_path.exists():
            log("   PASS: JSON 文件创建成功")
            with open(json_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            if 'version' in data and 'model_info' in data:
                log("   PASS: JSON 内容正确")
            else:
                log("   FAIL: JSON 内容不完整")
                all_passed = False
        else:
            log("   FAIL: JSON 文件未创建")
            all_passed = False
        
        # 测试3: 导出参数为 CSV
        log("\n3. 测试导出参数为 CSV")
        csv_path = Path(temp_dir) / 'params.csv'
        exporter.export_params_to_csv(str(csv_path))
        
        if csv_path.exists():
            log("   PASS: 参数 CSV 文件创建成功")
        else:
            log("   FAIL: 参数 CSV 文件未创建")
            all_passed = False
        
        # 测试4: 所有模型类型导出
        log("\n4. 测试所有模型类型导出")
        model_configs = [
            ('exponential', 0.3 * np.exp(-0.001 * cycles) + 0.7),
            ('power_law', 0.3 * np.power(cycles + 1, -0.5) + 0.7),
            ('double_exponential', 0.2 * np.exp(-0.01 * cycles) + 0.1 * np.exp(-0.001 * cycles) + 0.7),
        ]
        
        for model_type, test_cap in model_configs:
            try:
                ft = TemperatureFitter(model_type=model_type)
                ft.add_temperature_interval('测试', 0, 25, cycles, test_cap)
                ft.fit_all_intervals()
                
                exp = ParameterExporter(fitter=ft)
                result = exp.export_to_dict()
                
                if result['model_info']['model_type'] == model_type:
                    log(f"   PASS: {model_type} 导出正确")
                else:
                    log(f"   FAIL: {model_type} 导出类型错误")
                    all_passed = False
            except Exception as e:
                log(f"   FAIL: {model_type} 导出失败 - {e}")
                all_passed = False
        
        # 测试5: 参数文本报告
        log("\n5. 测试参数文本报告")
        exp = ParameterExporter(fitter=fitter)
        report = exp.generate_parameter_text_report()
        
        if '电池衰减模型参数报告' in report:
            log("   PASS: 报告标题")
        else:
            log("   FAIL: 报告标题")
            all_passed = False
        
        if '正常区间' in report:
            log("   PASS: 区间名称")
        else:
            log("   FAIL: 区间名称")
            all_passed = False
        
    finally:
        shutil.rmtree(temp_dir)
    
    return all_passed


def main():
    """主测试函数"""
    log("\n" + "=" * 60)
    log("补充测试套件 - 边界验证和稳定性测试")
    log("=" * 60)
    
    results = []
    
    # 运行所有测试
    try:
        results.append(('缺失值处理边界', test_missing_value_boundary()))
    except Exception as e:
        log(f"测试异常: {e}")
        import traceback
        traceback.print_exc()
        results.append(('缺失值处理边界', False))
    
    try:
        results.append(('拟合稳定性', test_fitting_stability()))
    except Exception as e:
        log(f"测试异常: {e}")
        import traceback
        traceback.print_exc()
        results.append(('拟合稳定性', False))
    
    try:
        results.append(('参数导出', test_parameter_export()))
    except Exception as e:
        log(f"测试异常: {e}")
        import traceback
        traceback.print_exc()
        results.append(('参数导出', False))
    
    # 汇总结果
    log("\n" + "=" * 60)
    log("测试结果汇总")
    log("=" * 60)
    
    passed = sum(1 for _, result in results if result)
    failed = len(results) - passed
    
    for name, result in results:
        status = "✓ 通过" if result else "✗ 失败"
        log(f"{status}: {name}")
    
    log("\n" + "-" * 60)
    log(f"总计: {passed} 个通过, {failed} 个失败")
    log("=" * 60)
    
    if failed == 0:
        log("\n✓ 所有补充测试通过！")
        return 0
    else:
        log("\n✗ 部分补充测试失败，请检查代码。")
        return 1


if __name__ == '__main__':
    exit_code = main()
    
    # 写入输出到文件
    output_file = Path(__file__).parent / 'test_output.txt'
    with open(output_file, 'w', encoding='utf-8') as f:
        f.write('\n'.join(output_lines))
    
    print(f"\n输出已保存到: {output_file}")
    sys.exit(exit_code)
