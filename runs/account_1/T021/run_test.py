#!/usr/bin/env python3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / 'src'))

import numpy as np
from battery_simulator import (
    DegradationModel, TemperatureFitter, ErrorReport, IntervalStatus
)

def run_all_tests():
    print("\n" + "=" * 60)
    print("验证修复效果 - 测试套件")
    print("=" * 60 + "\n")
    
    results = []
    
    # 测试1: NaN 数据检测
    print("=" * 60)
    print("测试1: NaN 数据检测")
    print("=" * 60)
    
    try:
        model = DegradationModel()
        cycles = np.linspace(0, 1000, 20)
        cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
        
        # 正常数据应该可以拟合
        params = model.fit(cycles, cap)
        print(f"✓ 正常数据拟合成功，参数: {params}")
        
        # 包含 NaN 的数据应该抛出 ValueError
        cap_with_nan = cap.copy()
        cap_with_nan[5] = np.nan
        
        try:
            model.fit(cycles, cap_with_nan)
            print("✗ 错误: 包含 NaN 的数据没有被检测到")
            results.append(("test_nan_data_detection", False))
        except ValueError as e:
            print(f"✓ NaN 数据被正确检测到: {e}")
            results.append(("test_nan_data_detection", True))
    except Exception as e:
        print(f"✗ 测试异常: {e}")
        results.append(("test_nan_data_detection", False))
    
    # 测试2: inf 数据检测
    print("\n" + "=" * 60)
    print("测试2: inf 数据检测")
    print("=" * 60)
    
    try:
        model = DegradationModel()
        cycles = np.linspace(0, 1000, 20)
        cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
        
        cap_with_inf = cap.copy()
        cap_with_inf[5] = np.inf
        
        try:
            model.fit(cycles, cap_with_inf)
            print("✗ 错误: 包含 inf 的数据没有被检测到")
            results.append(("test_inf_data_detection", False))
        except ValueError as e:
            print(f"✓ inf 数据被正确检测到: {e}")
            results.append(("test_inf_data_detection", True))
    except Exception as e:
        print(f"✗ 测试异常: {e}")
        results.append(("test_inf_data_detection", False))
    
    # 测试3: TemperatureFitter 处理异常数据
    print("\n" + "=" * 60)
    print("测试3: TemperatureFitter 处理异常数据")
    print("=" * 60)
    
    try:
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        
        normal_cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
        fitter.add_temperature_interval(
            label='正常区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=normal_cap
        )
        print(f"✓ 添加正常区间成功")
        
        cap_with_nan = normal_cap.copy()
        cap_with_nan[5] = np.nan
        fitter.add_temperature_interval(
            label='异常区间(NaN)',
            min_temp=25.0,
            max_temp=50.0,
            cycles=cycles,
            capacities=cap_with_nan
        )
        print(f"✓ 添加包含 NaN 的区间成功（已标记为无效数据）")
        
        interval1 = fitter.get_temperature_interval('正常区间')
        interval2 = fitter.get_temperature_interval('异常区间(NaN)')
        
        print(f"  - 正常区间状态: {interval1.status.value}")
        print(f"  - 异常区间状态: {interval2.status.value}")
        print(f"  - 异常区间错误信息: {interval2.error_message}")
        
        if interval1.status == IntervalStatus.PENDING and interval2.status == IntervalStatus.INVALID_DATA:
            results.append(("test_temperature_fitter_with_anomalous_data", True))
        else:
            results.append(("test_temperature_fitter_with_anomalous_data", False))
    except Exception as e:
        print(f"✗ 测试异常: {e}")
        results.append(("test_temperature_fitter_with_anomalous_data", False))
    
    # 测试4: 拟合时跳过异常区间
    print("\n" + "=" * 60)
    print("测试4: 拟合时跳过异常区间")
    print("=" * 60)
    
    try:
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        
        normal_cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
        fitter.add_temperature_interval(
            label='正常区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=normal_cap
        )
        
        cap_with_nan = normal_cap.copy()
        cap_with_nan[5] = np.nan
        fitter.add_temperature_interval(
            label='异常区间(NaN)',
            min_temp=25.0,
            max_temp=50.0,
            cycles=cycles,
            capacities=cap_with_nan
        )
        
        params = fitter.fit_all_intervals()
        
        print(f"✓ 拟合完成")
        print(f"  - 返回的参数数量: {len(params)}")
        print(f"  - 参数包含的区间: {list(params.keys())}")
        
        anomalous = fitter.get_anomalous_intervals()
        print(f"  - 异常区间数量: {len(anomalous)}")
        print(f"  - 异常区间: {list(anomalous.keys())}")
        
        if (len(params) == 1 and '正常区间' in params and 
            fitter.get_interval_status('正常区间') == IntervalStatus.FITTED and
            fitter.get_interval_status('异常区间(NaN)') == IntervalStatus.INVALID_DATA and
            len(anomalous) == 1 and '异常区间(NaN)' in anomalous):
            results.append(("test_fit_skips_anomalous_intervals", True))
        else:
            results.append(("test_fit_skips_anomalous_intervals", False))
    except Exception as e:
        print(f"✗ 测试异常: {e}")
        results.append(("test_fit_skips_anomalous_intervals", False))
    
    # 测试5: 误差报告显示异常区间
    print("\n" + "=" * 60)
    print("测试5: 误差报告显示异常区间")
    print("=" * 60)
    
    try:
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        
        normal_cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
        fitter.add_temperature_interval(
            label='正常区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=normal_cap
        )
        
        cap_with_nan = normal_cap.copy()
        cap_with_nan[5] = np.nan
        fitter.add_temperature_interval(
            label='异常区间(NaN)',
            min_temp=25.0,
            max_temp=50.0,
            cycles=cycles,
            capacities=cap_with_nan
        )
        
        fitter.fit_all_intervals()
        
        error_report = ErrorReport(fitter=fitter)
        metrics = error_report.calculate_all_intervals()
        
        print(f"✓ 误差计算完成")
        print(f"  - 正常区间的误差指标数量: {len(metrics)}")
        print(f"  - 是否存在异常区间: {error_report.has_anomalous_intervals()}")
        
        summary = error_report.generate_summary_report()
        
        print("\n" + "-" * 60)
        print("汇总报告预览:")
        print("-" * 60)
        print(summary)
        print("-" * 60)
        
        export_dict = error_report.export_summary_to_dict()
        print(f"\n✓ 导出字典结构检查:")
        print(f"  - 包含 'normal_intervals': {'normal_intervals' in export_dict}")
        print(f"  - 包含 'anomalous_intervals': {'anomalous_intervals' in export_dict}")
        print(f"  - 正常区间数量: {len(export_dict['normal_intervals'])}")
        print(f"  - 异常区间数量: {len(export_dict['anomalous_intervals'])}")
        
        if (len(metrics) == 1 and '正常区间' in metrics and
            error_report.has_anomalous_intervals() == True and
            '异常区间警告' in summary and
            'normal_intervals' in export_dict and
            'anomalous_intervals' in export_dict and
            len(export_dict['normal_intervals']) == 1 and
            len(export_dict['anomalous_intervals']) == 1):
            results.append(("test_error_report_shows_anomalous_intervals", True))
        else:
            results.append(("test_error_report_shows_anomalous_intervals", False))
    except Exception as e:
        print(f"✗ 测试异常: {e}")
        import traceback
        traceback.print_exc()
        results.append(("test_error_report_shows_anomalous_intervals", False))
    
    # 测试6: 所有区间都正常的情况
    print("\n" + "=" * 60)
    print("测试6: 所有区间都正常的情况")
    print("=" * 60)
    
    try:
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        
        cap1 = 0.3 * np.exp(-0.001 * cycles) + 0.7
        cap2 = 0.25 * np.exp(-0.0012 * cycles) + 0.75
        
        fitter.add_temperature_interval(
            label='正常区间1',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=cap1
        )
        fitter.add_temperature_interval(
            label='正常区间2',
            min_temp=25.0,
            max_temp=50.0,
            cycles=cycles,
            capacities=cap2
        )
        
        fitter.fit_all_intervals()
        
        error_report = ErrorReport(fitter=fitter)
        error_report.calculate_all_intervals()
        
        summary = error_report.generate_summary_report()
        
        print(f"✓ 所有区间正常拟合")
        print(f"  - 是否存在异常区间: {error_report.has_anomalous_intervals()}")
        
        if (error_report.has_anomalous_intervals() == False and
            '所有区间拟合正常' in summary and
            '无异常区间' in summary):
            print("  - 报告显示: '所有区间拟合正常，无异常区间'")
            results.append(("test_all_normal_intervals", True))
        else:
            results.append(("test_all_normal_intervals", False))
    except Exception as e:
        print(f"✗ 测试异常: {e}")
        results.append(("test_all_normal_intervals", False))
    
    # 汇总结果
    print("\n" + "=" * 60)
    print("测试结果汇总")
    print("=" * 60)
    
    passed = 0
    failed = 0
    for name, result in results:
        status = "✓ 通过" if result else "✗ 失败"
        print(f"{status}: {name}")
        if result:
            passed += 1
        else:
            failed += 1
    
    print("\n" + "-" * 60)
    print(f"总计: {passed} 个通过, {failed} 个失败")
    print("=" * 60)
    
    if failed == 0:
        print("\n✓ 所有测试通过！修复效果已验证。")
        return 0
    else:
        print("\n✗ 部分测试失败，请检查代码。")
        return 1

if __name__ == '__main__':
    sys.exit(run_all_tests())
