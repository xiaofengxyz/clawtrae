#!/usr/bin/env python3
"""
电池衰减仿真工具
用于按温度区间拟合衰减曲线、生成误差报告和导出参数

用法:
    python main.py
    python main.py --model-type power_law
    python main.py --output-dir ./output
"""

import sys
import os
import argparse
from pathlib import Path
from typing import Dict, List

# 添加 src 目录到 Python 路径
sys.path.insert(0, str(Path(__file__).parent / 'src'))

import numpy as np
from battery_simulator import DegradationModel, TemperatureFitter
from battery_simulator import ErrorReport, ParameterExporter


def generate_sample_data() -> Dict[str, Dict]:
    """
    生成模拟的电池衰减数据
    不同温度区间有不同的衰减特性
    
    返回:
        包含各温度区间数据的字典
    """
    np.random.seed(42)
    
    # 定义温度区间
    intervals = {
        '低温(-10°C~10°C)': {
            'min_temp': -10.0,
            'max_temp': 10.0,
            'params': {'a': 0.35, 'b': 0.0008, 'c': 0.65},
            'noise': 0.015
        },
        '常温(10°C~30°C)': {
            'min_temp': 10.0,
            'max_temp': 30.0,
            'params': {'a': 0.28, 'b': 0.0005, 'c': 0.72},
            'noise': 0.01
        },
        '高温(30°C~50°C)': {
            'min_temp': 30.0,
            'max_temp': 50.0,
            'params': {'a': 0.25, 'b': 0.0012, 'c': 0.75},
            'noise': 0.012
        }
    }
    
    # 生成数据点
    cycles = np.linspace(0, 1000, 20)
    
    result = {}
    for label, info in intervals.items():
        # 基础衰减曲线
        a, b, c = info['params']['a'], info['params']['b'], info['params']['c']
        true_capacity = a * np.exp(-b * cycles) + c
        
        # 添加噪声
        noise = np.random.normal(0, info['noise'], size=len(cycles))
        measured_capacity = true_capacity + noise
        
        # 确保容量在合理范围内
        measured_capacity = np.clip(measured_capacity, 0.6, 1.0)
        
        result[label] = {
            'min_temp': info['min_temp'],
            'max_temp': info['max_temp'],
            'cycles': cycles,
            'capacities': measured_capacity,
            'true_params': info['params']
        }
    
    return result


def run_simulation(model_type: str = 'exponential', output_dir: str = None) -> None:
    """
    运行电池衰减仿真
    
    参数:
        model_type: 衰减模型类型
        output_dir: 输出目录
    """
    print("=" * 60)
    print("电池衰减仿真工具")
    print("=" * 60)
    print(f"模型类型: {model_type}")
    print(f"输出目录: {output_dir or '不导出文件'}")
    print("=" * 60)
    print()
    
    # 1. 生成模拟数据
    print("【步骤 1】生成模拟数据...")
    sample_data = generate_sample_data()
    print(f"生成了 {len(sample_data)} 个温度区间的数据")
    for label, data in sample_data.items():
        print(f"  - {label}: {len(data['cycles'])} 个数据点")
    print()
    
    # 2. 创建温度区间拟合器
    print("【步骤 2】创建温度区间拟合器并添加数据...")
    fitter = TemperatureFitter(model_type=model_type)
    
    for label, data in sample_data.items():
        fitter.add_temperature_interval(
            label=label,
            min_temp=data['min_temp'],
            max_temp=data['max_temp'],
            cycles=data['cycles'],
            capacities=data['capacities']
        )
    print("数据添加完成")
    print()
    
    # 3. 拟合所有温度区间
    print("【步骤 3】拟合所有温度区间的衰减曲线...")
    try:
        params = fitter.fit_all_intervals()
        print("拟合成功!")
        for label, p in params.items():
            print(f"  - {label}: 参数 = {[f'{x:.6f}' for x in p]}")
    except Exception as e:
        print(f"拟合失败: {e}")
        return
    print()
    
    # 4. 计算误差指标
    print("【步骤 4】计算拟合误差指标...")
    error_report = ErrorReport(fitter=fitter)
    try:
        error_metrics = error_report.calculate_all_intervals()
        print("误差计算完成!")
        for label, metrics in error_metrics.items():
            print(f"  - {label}: R² = {metrics.r2:.6f}, RMSE = {metrics.rmse:.6f}")
    except Exception as e:
        print(f"误差计算失败: {e}")
        return
    print()
    
    # 5. 生成报告
    print("【步骤 5】生成汇总报告...")
    print()
    print(error_report.generate_summary_report())
    print()
    
    # 6. 生成详细参数报告
    print("【步骤 6】生成详细参数报告...")
    print()
    exporter = ParameterExporter(fitter=fitter, error_report=error_report)
    print(exporter.generate_parameter_text_report())
    print()
    
    # 7. 导出文件（如果指定了输出目录）
    if output_dir:
        print("【步骤 7】导出结果文件...")
        output_path = Path(output_dir)
        output_path.mkdir(parents=True, exist_ok=True)
        
        # 导出 JSON
        json_file = output_path / 'simulation_results.json'
        exporter.export_to_json(str(json_file))
        print(f"  - 已导出 JSON 文件: {json_file}")
        
        # 导出参数 CSV
        params_csv = output_path / 'fitted_parameters.csv'
        exporter.export_params_to_csv(str(params_csv))
        print(f"  - 已导出参数 CSV: {params_csv}")
        
        # 导出误差 CSV
        errors_csv = output_path / 'error_metrics.csv'
        exporter.export_errors_to_csv(str(errors_csv))
        print(f"  - 已导出误差 CSV: {errors_csv}")
        
        print()
    
    print("=" * 60)
    print("仿真完成!")
    print("=" * 60)


def main():
    """主函数"""
    parser = argparse.ArgumentParser(
        description='电池衰减仿真工具 - 按温度区间拟合衰减曲线',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog='''
示例:
  python main.py                    # 使用默认指数模型运行
  python main.py --model-type power_law  # 使用幂律模型
  python main.py --output-dir ./results   # 导出结果到指定目录
        '''
    )
    
    parser.add_argument(
        '--model-type', '-m',
        choices=['exponential', 'power_law', 'double_exponential'],
        default='exponential',
        help='衰减模型类型 (默认: exponential)'
    )
    
    parser.add_argument(
        '--output-dir', '-o',
        type=str,
        default=None,
        help='输出目录，用于导出结果文件 (默认: 不导出)'
    )
    
    parser.add_argument(
        '--verbose', '-v',
        action='store_true',
        help='显示详细输出'
    )
    
    args = parser.parse_args()
    
    try:
        run_simulation(
            model_type=args.model_type,
            output_dir=args.output_dir
        )
    except KeyboardInterrupt:
        print("\n用户中断操作")
        sys.exit(0)
    except Exception as e:
        print(f"\n发生错误: {e}")
        if args.verbose:
            import traceback
            traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
