import numpy as np
from src.simulation import (
    fit_temperature_curve,
    generate_error_report,
    DataPointStatus
)

def test_missing_values_not_cause_nan():
    print('=' * 60)
    print('测试1: 温度缺失值不会让拟合结果变成 NaN')
    print('=' * 60)

    cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    temperatures = [25.0, 26.0, None, 28.0, np.nan, 30.0, 31.0, 32.0, 33.0, 34.0]

    print(f'输入数据:')
    print(f'  cycles: {cycles}')
    print(f'  temperatures: {temperatures}')
    print()

    fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)

    print(f'拟合结果:')
    print(f'  success: {fit_result.success}')
    print(f'  coefficients: {fit_result.coefficients}')
    print(f'  valid_points_count: {fit_result.valid_points_count}')
    print(f'  total_points_count: {fit_result.total_points_count}')
    print(f'  message: {fit_result.message}')
    print()

    if fit_result.coefficients is not None:
        has_nan = np.any(np.isnan(fit_result.coefficients))
        print(f'系数中是否有 NaN: {has_nan}')
        if has_nan:
            print('❌ 测试失败: 系数包含 NaN')
            return False
        else:
            print('✅ 测试通过: 系数不包含 NaN')
    print()

    print('数据点状态:')
    for p in all_points:
        print(f'  index={p.index}, x={p.x}, status={p.status.value}, raw_value={p.raw_value}')
    print()
    
    return True


def test_error_report_marks_anomaly_intervals():
    print('=' * 60)
    print('测试2: 误差报告正确标记异常区间')
    print('=' * 60)

    cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    temperatures = [
        25.0, 26.0, 27.0,
        None, None,
        30.0, 31.0,
        np.nan,
        33.0, 34.0
    ]

    print(f'输入数据:')
    print(f'  cycles: {cycles}')
    print(f'  temperatures: {temperatures}')
    print()

    fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
    error_report = generate_error_report(all_points, fit_result)

    print(f'误差报告摘要: {error_report.summary}')
    print()

    print(f'异常区间 ({len(error_report.anomaly_intervals)} 个):')
    for i, interval in enumerate(error_report.anomaly_intervals):
        print(f'  区间 {i+1}:')
        print(f'    类型: {interval["type"]}')
        print(f'    起始索引: {interval["start_index"]} (x={interval["start_x"]})')
        print(f'    结束索引: {interval["end_index"]} (x={interval["end_x"]})')
        print(f'    点数: {interval["count"]}')
    print()

    print('各点误差详情:')
    for pe in error_report.point_errors:
        if pe['status'] == 'valid':
            print(f'  index={pe["index"]}: status={pe["status"]}, actual={pe["actual"]:.2f}, predicted={pe["predicted"]:.2f}, residual={pe["residual"]:.4f}')
        else:
            print(f'  index={pe["index"]}: status={pe["status"]}, raw_value={pe["raw_value"]}')
    print()

    if len(error_report.anomaly_intervals) == 2:
        print('✅ 测试通过: 正确标记了2个异常区间')
        return True
    else:
        print(f'❌ 测试失败: 期望2个异常区间，实际{len(error_report.anomaly_intervals)}个')
        return False


def test_insufficient_valid_points_graceful():
    print('=' * 60)
    print('测试3: 有效点不足时的优雅处理')
    print('=' * 60)

    cycles = [0, 1, 2, 3, 4]
    temperatures = [25.0, None, None, None, 29.0]

    print(f'输入数据:')
    print(f'  cycles: {cycles}')
    print(f'  temperatures: {temperatures}')
    print()

    fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=2)

    print(f'拟合结果:')
    print(f'  success: {fit_result.success}')
    print(f'  coefficients: {fit_result.coefficients}')
    print(f'  valid_points_count: {fit_result.valid_points_count}')
    print(f'  total_points_count: {fit_result.total_points_count}')
    print(f'  message: {fit_result.message}')
    print()

    error_report = generate_error_report(all_points, fit_result)

    print(f'即使拟合失败，误差报告仍标记异常区间:')
    for i, interval in enumerate(error_report.anomaly_intervals):
        print(f'  区间 {i+1}: 类型={interval["type"]}, 索引范围=[{interval["start_index"]}, {interval["end_index"]}]')
    print()

    if fit_result.success == False and len(error_report.anomaly_intervals) == 1:
        print('✅ 测试通过: 有效点不足时优雅处理，且仍能标记异常区间')
        return True
    else:
        print('❌ 测试失败')
        return False


def test_outlier_detection():
    print('=' * 60)
    print('测试4: 离群值检测和标记')
    print('=' * 60)

    cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    temperatures = [25.0, 25.1, 25.2, 25.3, 25.4, 100.0, 25.6, 25.7, 25.8, 25.9]

    print(f'输入数据 (包含一个明显离群值 100.0):')
    print(f'  cycles: {cycles}')
    print(f'  temperatures: {temperatures}')
    print()

    fit_result, all_points = fit_temperature_curve(
        cycles, temperatures, degree=1, outlier_threshold=2.0
    )
    error_report = generate_error_report(all_points, fit_result)

    print(f'拟合结果:')
    print(f'  success: {fit_result.success}')
    print(f'  valid_points_count: {fit_result.valid_points_count}')
    print()

    outlier_points = [p for p in all_points if p.status == DataPointStatus.OUTLIER]
    print(f'检测到的离群值点: {[p.index for p in outlier_points]}')
    print()

    outlier_intervals = [i for i in error_report.anomaly_intervals if i["type"] == "outlier"]
    print(f'误差报告中的离群值区间:')
    for i, interval in enumerate(outlier_intervals):
        print(f'  区间 {i+1}: 类型={interval["type"]}, 索引范围=[{interval["start_index"]}, {interval["end_index"]}]')
    print()

    if len(outlier_points) == 1 and outlier_points[0].index == 5:
        print('✅ 测试通过: 正确检测并标记了离群值')
        return True
    else:
        print('❌ 测试失败')
        return False


if __name__ == '__main__':
    results = []
    
    results.append(test_missing_values_not_cause_nan())
    results.append(test_error_report_marks_anomaly_intervals())
    results.append(test_insufficient_valid_points_graceful())
    results.append(test_outlier_detection())
    
    print('=' * 60)
    print('测试汇总')
    print('=' * 60)
    
    passed = sum(results)
    total = len(results)
    
    print(f'通过: {passed}/{total}')
    
    if passed == total:
        print('✅ 所有测试通过!')
    else:
        print('❌ 部分测试失败')
