#!/usr/bin/env python3
"""
项目验证脚本
用于验证电池衰减仿真工具的各个功能模块是否正常工作
"""

import sys
from pathlib import Path

# 添加 src 目录到 Python 路径
sys.path.insert(0, str(Path(__file__).parent / 'src'))

import numpy as np
from battery_simulator import (
    DegradationModel, TemperatureFitter, ErrorReport, ParameterExporter
)


def verify_degradation_model():
    """验证 DegradationModel 类"""
    print("=" * 60)
    print("验证 DegradationModel 类...")
    print("=" * 60)
    
    # 1. 测试初始化
    model = DegradationModel()
    print("✓ 默认初始化成功")
    
    # 2. 测试不同模型类型
    for model_type in ['exponential', 'power_law', 'double_exponential']:
        model = DegradationModel(model_type=model_type)
        print(f"✓ {model_type} 模型初始化成功")
    
    # 3. 生成测试数据
    np.random.seed(42)
    cycles = np.linspace(0, 1000, 20)
    true_params = {'a': 0.3, 'b': 0.001, 'c': 0.7}
    true_capacity = true_params['a'] * np.exp(-true_params['b'] * cycles) + true_params['c']
    noisy_capacity = true_capacity + np.random.normal(0, 0.01, size=len(cycles))
    
    # 4. 测试拟合
    model = DegradationModel()
    params = model.fit(cycles, noisy_capacity)
    print(f"✓ 拟合成功，参数: a={params[0]:.6f}, b={params[1]:.6f}, c={params[2]:.6f}")
    
    # 5. 测试预测
    predictions = model.predict([0, 500, 1000])
    print(f"✓ 预测成功，预测值: {[f'{p:.6f}' for p in predictions]}")
    
    # 6. 测试参数获取
    retrieved_params = model.get_params()
    print(f"✓ 参数获取成功: {[f'{p:.6f}' for p in retrieved_params]}")
    
    print()
    return True


def verify_temperature_fitter():
    """验证 TemperatureFitter 类"""
    print("=" * 60)
    print("验证 TemperatureFitter 类...")
    print("=" * 60)
    
    # 1. 初始化
    fitter = TemperatureFitter()
    print("✓ 初始化成功")
    
    # 2. 生成不同温度区间的数据
    np.random.seed(42)
    cycles = np.linspace(0, 1000, 20)
    
    # 低温区间
    low_temp_cap = 0.35 * np.exp(-0.0008 * cycles) + 0.65 + np.random.normal(0, 0.015, size=20)
    # 常温区间
    normal_temp_cap = 0.28 * np.exp(-0.0005 * cycles) + 0.72 + np.random.normal(0, 0.01, size=20)
    # 高温区间
    high_temp_cap = 0.25 * np.exp(-0.0012 * cycles) + 0.75 + np.random.normal(0, 0.012, size=20)
    
    # 3. 添加温度区间
    fitter.add_temperature_interval(
        label='低温(-10°C~10°C)',
        min_temp=-10.0,
        max_temp=10.0,
        cycles=cycles,
        capacities=low_temp_cap
    )
    print("✓ 低温区间添加成功")
    
    fitter.add_temperature_interval(
        label='常温(10°C~30°C)',
        min_temp=10.0,
        max_temp=30.0,
        cycles=cycles,
        capacities=normal_temp_cap
    )
    print("✓ 常温区间添加成功")
    
    fitter.add_temperature_interval(
        label='高温(30°C~50°C)',
        min_temp=30.0,
        max_temp=50.0,
        cycles=cycles,
        capacities=high_temp_cap
    )
    print("✓ 高温区间添加成功")
    
    # 4. 列出区间
    intervals = fitter.list_intervals()
    print(f"✓ 列出区间成功: {intervals}")
    
    # 5. 拟合所有区间
    params = fitter.fit_all_intervals()
    print(f"✓ 拟合所有区间成功，共 {len(params)} 个区间")
    for label, p in params.items():
        print(f"  - {label}: 参数 = {[f'{x:.6f}' for x in p]}")
    
    # 6. 预测
    predictions = fitter.predict_for_interval('低温(-10°C~10°C)', [0, 500, 1000])
    print(f"✓ 低温区间预测成功: {[f'{p:.6f}' for p in predictions]}")
    
    # 7. 获取所有参数
    all_params = fitter.get_all_params()
    print(f"✓ 获取所有参数成功，共 {len(all_params)} 个区间")
    
    print()
    return fitter


def verify_error_report(fitter):
    """验证 ErrorReport 类"""
    print("=" * 60)
    print("验证 ErrorReport 类...")
    print("=" * 60)
    
    # 1. 初始化
    error_report = ErrorReport(fitter=fitter)
    print("✓ 初始化成功")
    
    # 2. 计算所有区间的误差
    metrics = error_report.calculate_all_intervals()
    print(f"✓ 计算所有区间误差成功，共 {len(metrics)} 个区间")
    
    for label, m in metrics.items():
        print(f"  - {label}: R²={m.r2:.6f}, RMSE={m.rmse:.6f}")
    
    # 3. 生成汇总报告
    summary_report = error_report.generate_summary_report()
    print("✓ 生成汇总报告成功")
    print("报告预览 (前100字符):", summary_report[:100], "...")
    
    # 4. 生成详细报告
    first_label = list(metrics.keys())[0]
    detailed_report = error_report.generate_detailed_report(first_label)
    print(f"✓ 生成 '{first_label}' 详细报告成功")
    
    # 5. 导出为字典
    metrics_dict = error_report.export_summary_to_dict()
    print(f"✓ 导出为字典成功，包含 {len(metrics_dict)} 个区间")
    
    print()
    return error_report


def verify_parameter_exporter(fitter, error_report):
    """验证 ParameterExporter 类"""
    print("=" * 60)
    print("验证 ParameterExporter 类...")
    print("=" * 60)
    
    # 1. 初始化
    exporter = ParameterExporter(fitter=fitter, error_report=error_report)
    print("✓ 初始化成功")
    
    # 2. 导出为字典
    result_dict = exporter.export_to_dict()
    print(f"✓ 导出为字典成功，包含 keys: {list(result_dict.keys())}")
    
    # 3. 生成参数文本报告
    param_report = exporter.generate_parameter_text_report()
    print("✓ 生成参数文本报告成功")
    print("报告预览 (前100字符):", param_report[:100], "...")
    
    # 4. 测试导出到文件（使用临时目录）
    import tempfile
    import os
    
    with tempfile.TemporaryDirectory() as temp_dir:
        # 导出 JSON
        json_path = os.path.join(temp_dir, 'results.json')
        exporter.export_to_json(json_path)
        print(f"✓ 导出 JSON 文件成功: {json_path}")
        
        # 导出参数 CSV
        params_csv = os.path.join(temp_dir, 'params.csv')
        exporter.export_params_to_csv(params_csv)
        print(f"✓ 导出参数 CSV 成功: {params_csv}")
        
        # 导出误差 CSV
        errors_csv = os.path.join(temp_dir, 'errors.csv')
        exporter.export_errors_to_csv(errors_csv)
        print(f"✓ 导出误差 CSV 成功: {errors_csv}")
        
        # 验证文件存在
        assert os.path.exists(json_path), "JSON 文件不存在"
        assert os.path.exists(params_csv), "参数 CSV 文件不存在"
        assert os.path.exists(errors_csv), "误差 CSV 文件不存在"
        
        print("✓ 所有导出文件验证通过")
    
    print()
    return True


def verify_exceptions():
    """验证异常处理"""
    print("=" * 60)
    print("验证异常处理...")
    print("=" * 60)
    
    # 1. 测试无效模型类型
    try:
        DegradationModel(model_type='invalid')
        assert False, "应该抛出 ValueError"
    except ValueError as e:
        print(f"✓ 无效模型类型抛出 ValueError: {e}")
    
    # 2. 测试拟合前预测
    try:
        model = DegradationModel()
        model.predict([0, 100])
        assert False, "应该抛出 RuntimeError"
    except RuntimeError as e:
        print(f"✓ 拟合前预测抛出 RuntimeError: {e}")
    
    # 3. 测试数据长度不匹配
    try:
        model = DegradationModel()
        model.fit([0, 1, 2], [1.0, 0.99])
        assert False, "应该抛出 ValueError"
    except ValueError as e:
        print(f"✓ 数据长度不匹配抛出 ValueError: {e}")
    
    # 4. 测试数据点不足
    try:
        model = DegradationModel()
        model.fit([0, 1], [1.0, 0.99])
        assert False, "应该抛出 ValueError"
    except ValueError as e:
        print(f"✓ 数据点不足抛出 ValueError: {e}")
    
    # 5. 测试添加重复区间
    try:
        fitter = TemperatureFitter()
        cycles = np.array([0, 100, 200])
        capacities = np.array([1.0, 0.99, 0.98])
        fitter.add_temperature_interval('测试', 0, 25, cycles, capacities)
        fitter.add_temperature_interval('测试', 0, 25, cycles, capacities)
        assert False, "应该抛出 ValueError"
    except ValueError as e:
        print(f"✓ 添加重复区间抛出 ValueError: {e}")
    
    # 6. 测试无效温度范围
    try:
        fitter = TemperatureFitter()
        cycles = np.array([0, 100, 200])
        capacities = np.array([1.0, 0.99, 0.98])
        fitter.add_temperature_interval('测试', 25, 0, cycles, capacities)
        assert False, "应该抛出 ValueError"
    except ValueError as e:
        print(f"✓ 无效温度范围抛出 ValueError: {e}")
    
    print()
    return True


def main():
    """主验证函数"""
    print("\n" + "=" * 60)
    print("电池衰减仿真工具 - 项目验证")
    print("=" * 60 + "\n")
    
    try:
        # 1. 验证 DegradationModel
        verify_degradation_model()
        
        # 2. 验证 TemperatureFitter
        fitter = verify_temperature_fitter()
        
        # 3. 验证 ErrorReport
        error_report = verify_error_report(fitter)
        
        # 4. 验证 ParameterExporter
        verify_parameter_exporter(fitter, error_report)
        
        # 5. 验证异常处理
        verify_exceptions()
        
        print("=" * 60)
        print("✓ 所有验证通过！项目功能正常工作。")
        print("=" * 60)
        
        return 0
        
    except Exception as e:
        import traceback
        print(f"\n✗ 验证失败: {e}")
        print("详细错误信息:")
        traceback.print_exc()
        return 1


if __name__ == '__main__':
    sys.exit(main())
