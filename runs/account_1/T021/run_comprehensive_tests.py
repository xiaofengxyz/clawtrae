#!/usr/bin/env python3
"""
运行所有补充测试的简单脚本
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

def test_missing_value_boundary():
    """测试缺失值处理边界"""
    print("\n" + "=" * 60)
    print("测试缺失值处理边界")
    print("=" * 60)
    
    all_passed = True
    
    model = DegradationModel()
    cycles = np.linspace(0, 1000, 20)
    cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
    
    # 测试1: 循环次数中的 NaN
    print("\n1. 测试循环次数中的 NaN")
    cycles_with_nan = cycles.copy()
    cycles_with_nan[5] = np.nan
    try:
        model.fit(cycles_with_nan, cap)
        print("   FAIL: 未检测到 NaN")
        all_passed = False
    except ValueError as e:
        print(f"   PASS: 检测到 NaN - {e}")
    
    # 测试2: 循环次数中的 inf
    print("\n2. 测试循环次数中的 inf")
    cycles_with_inf = cycles.copy()
    cycles_with_inf[5] = np.inf
    try:
        model.fit(cycles_with_inf, cap)
        print("   FAIL: 未检测到 inf")
        all_passed = False
    except ValueError as e:
        print(f"   PASS: 检测到 inf - {e}")
    
    # 测试3: 容量全部为 NaN
    print("\n3. 测试容量全部为 NaN")
    all_nan_cap = np.full_like(cycles, np.nan)
    try:
        model.fit(cycles, all_nan_cap)
        print("   FAIL: 未检测到全部 NaN")
        all_passed = False
    except ValueError as e:
        print(f"   PASS: 检测到全部 NaN - {e}")
    
    # 测试4: 空数组
    print("\n4. 测试空数组")
    try:
        model.fit(np.array([]), np.array([]))
        print("   FAIL: 未检测到空数组")
        all_passed = False
    except ValueError as e:
        print(f"   PASS: 检测到空数组 - {e}")
    
    # 测试5: 最小数据点(3个)
    print("\n5. 测试最小数据点(3个)")
    min_cycles = np.array([0, 500, 1000])
    min_cap = 0.3 * np.exp(-0.001 * min_cycles) + 0.7
    try:
        params = model.fit(min_cycles, min_cap)
        print(f"   PASS: 拟合成功 - 参数: {params}")
    except Exception as e:
        print(f"   FAIL: 拟合失败 - {e}")
        all_passed = False
    
    # 测试6: 数据点不足(2个)
    print("\n6. 测试数据点不足(2个)")
    try:
        model.fit([0, 100], [1.0, 0.99])
        print("   FAIL: 未检测到数据点不足")
        all_passed = False
    except ValueError as e:
        print(f"   PASS: 检测到数据点不足 - {e}")
    
    # 测试7: TemperatureFitter 中循环次数含 NaN
    print("\n7. 测试 TemperatureFitter 中循环次数含 NaN")
    fitter = TemperatureFitter()
    cycles_with_nan = cycles.copy()
    cycles_with_nan[5] = np.nan
    fitter.add_temperature_interval('测试', 0, 25, cycles_with_nan, cap)
    interval = fitter.get_temperature_interval('测试')
    if interval.status == IntervalStatus.INVALID_DATA:
        print(f"   PASS: 状态为 INVALID_DATA - {interval.error_message}")
    else:
        print(f"   FAIL: 状态不正确 - {interval.status}")
        all_passed = False
    
    return all_passed


def test_fitting_stability():
    """测试拟合稳定性"""
    print("\n" + "=" * 60)
    print("测试拟合稳定性")
    print("=" * 60)
    
    all_passed = True
    
    np.random.seed(42)
    cycles = np.linspace(0, 1000, 50)
    true_cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
    noisy_cap = true_cap + np.random.normal(0, 0.005, size=len(cycles))
    
    # 测试1: 多次运行一致性
    print("\n1. 测试多次运行一致性")
    params_list = []
    for i in range(5):
        m = DegradationModel()
        p = m.fit(cycles, noisy_cap)
        params_list.append(p)
        print(f"   运行 {i+1}: {p}")
    
    params_array = np.array(params_list)
    std_devs = np.std(params_array, axis=0)
    print(f"   参数标准差: {std_devs}")
    if np.all(std_devs < 0.0001):
        print("   PASS: 多次运行结果一致")
    else:
        print("   WARNING: 多次运行结果有差异")
    
    # 测试2: 低噪声稳定性
    print("\n2. 测试低噪声稳定性")
    np.random.seed(42)
    low_noise_cap = true_cap + np.random.normal(0, 0.001, size=len(cycles))
    m = DegradationModel()
    params = m.fit(cycles, low_noise_cap)
    pred = m.predict(cycles)
    r2 = 1 - np.sum((low_noise_cap - pred)**2) / np.sum((low_noise_cap - np.mean(low_noise_cap))**2)
    print(f"   参数: {params}")
    print(f"   R²: {r2}")
    if r2 > 0.95:
        print("   PASS: R² > 0.95")
    else:
        print("   FAIL: R² 过低")
        all_passed = False
    
    # 测试3: 高噪声稳定性
    print("\n3. 测试高噪声稳定性")
    np.random.seed(42)
    high_noise_cap = true_cap + np.random.normal(0, 0.05, size=len(cycles))
    m = DegradationModel()
    params = m.fit(cycles, high_noise_cap)
    if not np.any(np.isnan(params)) and not np.any(np.isinf(params)):
        print(f"   PASS: 参数无 NaN/inf - {params}")
    else:
        print(f"   FAIL: 参数包含 NaN/inf - {params}")
        all_passed = False
    
    # 测试4: 不同模型类型
    print("\n4. 测试不同模型类型")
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
                print(f"   PASS: {model_type} - 参数: {params}")
            else:
                print(f"   FAIL: {model_type} - 参数异常: {params}")
                all_passed = False
        except Exception as e:
            print(f"   FAIL: {model_type} - 异常: {e}")
            all_passed = False
    
    # 测试5: 极端数值
    print("\n5. 测试极端数值")
    extreme_cycles = np.linspace(0, 1e6, 20)
    extreme_cap = 0.3 * np.exp(-1e-6 * extreme_cycles) + 0.7
    try:
        m = DegradationModel()
        params = m.fit(extreme_cycles, extreme_cap)
        if not np.any(np.isnan(params)) and not np.any(np.isinf(params)):
            print(f"   PASS: 极端数值拟合成功 - {params}")
        else:
            print(f"   FAIL: 参数包含 NaN/inf")
            all_passed = False
    except Exception as e:
        print(f"   FAIL: 极端数值拟合失败 - {e}")
        all_passed = False
    
    # 测试6: 拟合结果无 NaN/inf
    print("\n6. 测试拟合结果无 NaN/inf")
    m = DegradationModel()
    params = m.fit(cycles, noisy_cap)
    if not np.any(np.isnan(params)) and not np.any(np.isinf(params)):
        print(f"   PASS: 参数无 NaN/inf")
    else:
        print(f"   FAIL: 参数包含 NaN/inf")
        all_passed = False
    
    param_errors = m.get_param_errors()
    if not np.any(np.isnan(param_errors)) and not np.any(np.isinf(param_errors)):
        print(f"   PASS: 参数误差无 NaN/inf")
    else:
        print(f"   FAIL: 参数误差包含 NaN/inf")
        all_passed = False
    
    predictions = m.predict(cycles)
    if not np.any(np.isnan(predictions)) and not np.any(np.isinf(predictions)):
        print(f"   PASS: 预测结果无 NaN/inf")
    else:
        print(f"   FAIL: 预测结果包含 NaN/inf")
        all_passed = False
    
    return all_passed


def test_parameter_export():
    """测试参数导出"""
    print("\n" + "=" * 60)
    print("测试参数导出")
    print("=" * 60)
    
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
        print("\n1. 测试导出为字典")
        exporter = ParameterExporter(fitter=fitter, error_report=error_report)
        result = exporter.export_to_dict()
        
        checks = [
            ('version' in result, 'version 字段'),
            ('model_info' in result, 'model_info 字段'),
            ('error_metrics' in result, 'error_metrics 字段'),
            (result['model_info']['model_type'] == 'exponential', 'model_type 正确'),
            (len(result['model_info']['intervals']) == 1, 'intervals 数量正确'),
        ]
        
        for check, desc in checks:
            if check:
                print(f"   PASS: {desc}")
            else:
                print(f"   FAIL: {desc}")
                all_passed = False
        
        # 测试2: 导出为 JSON
        print("\n2. 测试导出为 JSON")
        json_path = Path(temp_dir) / 'test.json'
        exporter.export_to_json(str(json_path))
        
        if json_path.exists():
            print("   PASS: JSON 文件创建成功")
            with open(json_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            if 'version' in data and 'model_info' in data:
                print("   PASS: JSON 内容正确")
            else:
                print("   FAIL: JSON 内容不完整")
                all_passed = False
        else:
            print("   FAIL: JSON 文件未创建")
            all_passed = False
        
        # 测试3: 导出参数为 CSV
        print("\n3. 测试导出参数为 CSV")
        csv_path = Path(temp_dir) / 'params.csv'
        exporter.export_params_to_csv(str(csv_path))
        
        if csv_path.exists():
            print("   PASS: 参数 CSV 文件创建成功")
            with open(csv_path, 'r', encoding='utf-8-sig') as f:
                reader = csv.reader(f)
                rows = list(reader)
            if len(rows) >= 2 and '温度区间' in rows[0]:
                print(f"   PASS: CSV 格式正确 - {len(rows)} 行")
            else:
                print("   FAIL: CSV 格式不正确")
                all_passed = False
        else:
            print("   FAIL: 参数 CSV 文件未创建")
            all_passed = False
        
        # 测试4: 导出误差为 CSV
        print("\n4. 测试导出误差为 CSV")
        err_csv_path = Path(temp_dir) / 'errors.csv'
        exporter.export_errors_to_csv(str(err_csv_path))
        
        if err_csv_path.exists():
            print("   PASS: 误差 CSV 文件创建成功")
            with open(err_csv_path, 'r', encoding='utf-8-sig') as f:
                reader = csv.reader(f)
                rows = list(reader)
            if len(rows) >= 2 and 'RMSE' in rows[0]:
                print(f"   PASS: CSV 格式正确 - {len(rows)} 行")
            else:
                print("   FAIL: CSV 格式不正确")
                all_passed = False
        else:
            print("   FAIL: 误差 CSV 文件未创建")
            all_passed = False
        
        # 测试5: 所有模型类型导出
        print("\n5. 测试所有模型类型导出")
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
                    print(f"   PASS: {model_type} 导出正确")
                else:
                    print(f"   FAIL: {model_type} 导出类型错误")
                    all_passed = False
            except Exception as e:
                print(f"   FAIL: {model_type} 导出失败 - {e}")
                all_passed = False
        
        # 测试6: 包含异常区间的导出
        print("\n6. 测试包含异常区间的导出")
        fitter_with_anomaly = TemperatureFitter()
        fitter_with_anomaly.add_temperature_interval('正常', 0, 25, cycles, capacities)
        
        cap_with_nan = capacities.copy()
        cap_with_nan[5] = np.nan
        fitter_with_anomaly.add_temperature_interval('异常', 25, 50, cycles, cap_with_nan)
        
        fitter_with_anomaly.fit_all_intervals()
        
        er = ErrorReport(fitter=fitter_with_anomaly)
        er.calculate_all_intervals()
        
        exp = ParameterExporter(fitter=fitter_with_anomaly, error_report=er)
        result = exp.export_to_dict()
        
        if len(result['model_info']['intervals']) == 2:
            print("   PASS: 导出包含所有区间")
        else:
            print("   FAIL: 导出区间数量不正确")
            all_passed = False
        
        summary = er.export_summary_to_dict()
        if 'normal_intervals' in summary and 'anomalous_intervals' in summary:
            print(f"   PASS: 摘要包含正常和异常区间")
            print(f"         正常区间: {len(summary['normal_intervals'])} 个")
            print(f"         异常区间: {len(summary['anomalous_intervals'])} 个")
        else:
            print("   FAIL: 摘要格式不正确")
            all_passed = False
        
        # 测试7: 未设置 fitter 的导出
        print("\n7. 测试未设置 fitter 的导出")
        exp_no_fitter = ParameterExporter()
        result = exp_no_fitter.export_to_dict()
        if result['model_info'] == {}:
            print("   PASS: 无 fitter 时 model_info 为空")
        else:
            print("   FAIL: 无 fitter 时 model_info 不为空")
            all_passed = False
        
        # 测试8: 参数文本报告
        print("\n8. 测试参数文本报告")
        exp = ParameterExporter(fitter=fitter)
        report = exp.generate_parameter_text_report()
        
        checks = [
            ('电池衰减模型参数报告' in report, '报告标题'),
            ('正常区间' in report, '区间名称'),
            ('拟合参数' in report, '拟合参数'),
            ('模型表达式' in report, '模型表达式'),
        ]
        
        for check, desc in checks:
            if check:
                print(f"   PASS: {desc}")
            else:
                print(f"   FAIL: {desc}")
                all_passed = False
        
    finally:
        shutil.rmtree(temp_dir)
    
    return all_passed


def main():
    """主测试函数"""
    print("\n" + "=" * 60)
    print("补充测试套件 - 边界验证和稳定性测试")
    print("=" * 60)
    
    results = []
    
    # 运行所有测试
    results.append(('缺失值处理边界', test_missing_value_boundary()))
    results.append(('拟合稳定性', test_fitting_stability()))
    results.append(('参数导出', test_parameter_export()))
    
    # 汇总结果
    print("\n" + "=" * 60)
    print("测试结果汇总")
    print("=" * 60)
    
    passed = sum(1 for _, result in results if result)
    failed = len(results) - passed
    
    for name, result in results:
        status = "✓ 通过" if result else "✗ 失败"
        print(f"{status}: {name}")
    
    print("\n" + "-" * 60)
    print(f"总计: {passed} 个通过, {failed} 个失败")
    print("=" * 60)
    
    if failed == 0:
        print("\n✓ 所有补充测试通过！")
        return 0
    else:
        print("\n✗ 部分补充测试失败，请检查代码。")
        return 1


if __name__ == '__main__':
    sys.exit(main())
