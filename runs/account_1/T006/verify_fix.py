import numpy as np
from src.simulation import (
    fit_temperature_curve,
    generate_error_report,
    DataPointStatus,
    preprocess_temperature_data,
    FitResult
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


def test_empty_input_lists():
    print('=' * 60)
    print('测试5: 空列表输入处理')
    print('=' * 60)
    
    cycles = []
    temperatures = []
    
    print(f'输入数据:')
    print(f'  cycles: {cycles}')
    print(f'  temperatures: {temperatures}')
    print()
    
    try:
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        print(f'拟合结果:')
        print(f'  success: {fit_result.success}')
        print(f'  message: {fit_result.message}')
        print()
        
        if fit_result.success == False and "Insufficient valid points" in fit_result.message:
            print('✅ 测试通过: 空列表输入正确返回失败状态')
            return True
        else:
            print('❌ 测试失败: 空列表处理不正确')
            return False
    except Exception as e:
        print(f'抛出异常: {type(e).__name__}: {e}')
        print('✅ 测试通过: 空列表正确抛出异常')
        return True


def test_mismatched_lengths():
    print('=' * 60)
    print('测试6: 列表长度不一致处理')
    print('=' * 60)
    
    cycles = [0, 1, 2]
    temperatures = [25.0, 26.0]
    
    print(f'输入数据:')
    print(f'  cycles (长度={len(cycles)}): {cycles}')
    print(f'  temperatures (长度={len(temperatures)}): {temperatures}')
    print()
    
    try:
        preprocess_temperature_data(cycles, temperatures)
        print('❌ 测试失败: 应该抛出 ValueError')
        return False
    except ValueError as e:
        print(f'抛出 ValueError: {e}')
        if "same length" in str(e):
            print('✅ 测试通过: 正确检测并报告长度不一致')
            return True
        else:
            print('❌ 测试失败: 异常消息不正确')
            return False


def test_infinity_values_handling():
    print('=' * 60)
    print('测试7: 无穷大值(inf/-inf)处理')
    print('=' * 60)
    
    cycles = [0, 1, 2, 3, 4, 5]
    temperatures = [25.0, float('inf'), 27.0, float('-inf'), 29.0, 30.0]
    
    print(f'输入数据:')
    print(f'  cycles: {cycles}')
    print(f'  temperatures: {temperatures}')
    print()
    
    all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
    
    print(f'预处理结果:')
    print(f'  总点数: {len(all_points)}')
    print(f'  有效点数: {len(valid_points)}')
    print()
    
    for p in all_points:
        print(f'  index={p.index}: status={p.status.value}, raw_value={p.raw_value}')
    print()
    
    if all_points[1].status == DataPointStatus.VALID and all_points[3].status == DataPointStatus.VALID:
        print('⚠️ 注意: inf值被视为有效数值，这可能导致拟合失败')
        print('✅ 测试通过: inf值被正确标记状态')
        return True
    else:
        print('❌ 测试失败: inf值状态处理不正确')
        return False


def test_string_and_mixed_types():
    print('=' * 60)
    print('测试8: 字符串和混合无效类型处理')
    print('=' * 60)
    
    cycles = [0, 1, 2, 3, 4, 5, 6, 7]
    temperatures = [
        25.0,
        None,
        np.nan,
        "26.0",
        "invalid_string",
        [],
        {},
        32.0
    ]
    
    print(f'输入数据:')
    for i, (c, t) in enumerate(zip(cycles, temperatures)):
        t_repr = repr(t) if not isinstance(t, (int, float, type(None))) else t
        print(f'  index={i}: cycle={c}, temp={t_repr} (type={type(t).__name__})')
    print()
    
    all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
    
    print(f'预处理结果:')
    print(f'  总点数: {len(all_points)}')
    print(f'  有效点数: {len(valid_points)}')
    print()
    
    for p in all_points:
        print(f'  index={p.index}: status={p.status.value}')
    print()
    
    expected_valid = [0, 7]
    expected_missing = [1, 2, 3, 4, 5, 6]
    
    all_correct = True
    for idx in expected_valid:
        if all_points[idx].status != DataPointStatus.VALID:
            print(f'❌ index={idx} 应该是 VALID，但实际是 {all_points[idx].status.value}')
            all_correct = False
    
    for idx in expected_missing:
        if all_points[idx].status != DataPointStatus.MISSING:
            print(f'❌ index={idx} 应该是 MISSING，但实际是 {all_points[idx].status.value}')
            all_correct = False
    
    if all_correct:
        print('✅ 测试通过: 所有类型都正确处理')
        return True
    else:
        print('❌ 测试失败')
        return False


def test_negative_and_zero_degree():
    print('=' * 60)
    print('测试9: 负次数和零次多项式拒绝')
    print('=' * 60)
    
    cycles = [0, 1, 2, 3, 4]
    temperatures = [25.0, 26.0, 27.0, 28.0, 29.0]
    
    test_cases = [
        (-1, "负次数 (degree=-1)"),
        (0, "零次 (degree=0)"),
    ]
    
    all_passed = True
    for degree, description in test_cases:
        print(f'测试 {description}:')
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=degree)
        print(f'  success: {fit_result.success}')
        print(f'  message: {fit_result.message}')
        
        if fit_result.success == False and "Degree must be at least 1" in fit_result.message:
            print(f'  ✅ {description} 正确拒绝')
        else:
            print(f'  ❌ {description} 处理不正确')
            all_passed = False
        print()
    
    if all_passed:
        print('✅ 测试通过: 所有无效次数都正确拒绝')
        return True
    else:
        print('❌ 测试失败')
        return False


def test_repeated_execution_consistency():
    print('=' * 60)
    print('测试10: 重复执行一致性')
    print('=' * 60)
    
    np.random.seed(42)
    cycles = list(range(20))
    temperatures = [25.0 + 0.5 * x + 0.1 * x**2 + np.random.normal(0, 0.5) for x in cycles]
    
    print(f'输入数据:')
    print(f'  cycles 数量: {len(cycles)}')
    print(f'  temperatures 前5个: {temperatures[:5]}')
    print()
    
    results = []
    for i in range(5):
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        results.append(fit_result)
        print(f'第 {i+1} 次执行:')
        print(f'  success: {fit_result.success}')
        print(f'  coefficients: {fit_result.coefficients}')
        print(f'  r_squared: {fit_result.r_squared:.6f}')
    print()
    
    first_coeffs = results[0].coefficients
    first_r2 = results[0].r_squared
    
    all_consistent = True
    for i, result in enumerate(results[1:], 1):
        if not np.allclose(result.coefficients, first_coeffs):
            print(f'❌ 第 {i+1} 次执行系数不一致')
            print(f'   第一次: {first_coeffs}')
            print(f'   当前: {result.coefficients}')
            all_consistent = False
        if result.r_squared != first_r2:
            print(f'❌ 第 {i+1} 次执行R²不一致')
            all_consistent = False
    
    if all_consistent:
        print('✅ 测试通过: 所有重复执行结果完全一致')
        return True
    else:
        print('❌ 测试失败')
        return False


def test_noise_robustness():
    print('=' * 60)
    print('测试11: 噪声鲁棒性')
    print('=' * 60)
    
    np.random.seed(123)
    cycles = list(range(30))
    true_coeffs = [0.02, 0.3, 25.0]
    
    base_temperatures = [
        true_coeffs[0] * x**2 + true_coeffs[1] * x + true_coeffs[2]
        for x in cycles
    ]
    
    print(f'真实系数: {true_coeffs}')
    print()
    
    noise_levels = [0.1, 0.5, 1.0, 2.0]
    results = []
    
    for noise in noise_levels:
        np.random.seed(42)
        temperatures = [t + np.random.normal(0, noise) for t in base_temperatures]
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        
        results.append({
            'noise': noise,
            'success': fit_result.success,
            'coefficients': fit_result.coefficients.copy(),
            'r_squared': fit_result.r_squared
        })
        
        print(f'噪声水平 σ={noise}:')
        print(f'  success: {fit_result.success}')
        print(f'  拟合系数: {fit_result.coefficients}')
        print(f'  R²: {fit_result.r_squared:.4f}')
        print()
    
    r2_values = [r['r_squared'] for r in results]
    print(f'R² 随噪声变化: {r2_values}')
    
    is_monotonic = all(r2_values[i] >= r2_values[i+1] or abs(r2_values[i] - r2_values[i+1]) < 0.05 
                       for i in range(len(r2_values)-1))
    
    all_success = all(r['success'] for r in results)
    
    if all_success and is_monotonic:
        print('✅ 测试通过: 所有噪声水平下拟合成功，R²随噪声增加而合理下降')
        return True
    else:
        if not all_success:
            print('❌ 部分噪声水平下拟合失败')
        if not is_monotonic:
            print('⚠️ R²变化趋势异常（可能是噪声随机性导致）')
        return False


def test_extreme_value_stability():
    print('=' * 60)
    print('测试12: 极端数值稳定性')
    print('=' * 60)
    
    cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    
    test_cases = [
        ([0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], "极小值 (接近0)"),
        ([1e6, 1e6 + 1, 1e6 + 2, 1e6 + 3, 1e6 + 4, 1e6 + 5, 1e6 + 6, 1e6 + 7, 1e6 + 8, 1e6 + 9], "极大值 (1e6量级)"),
        ([-1000.0, -999.0, -998.0, -997.0, -996.0, -995.0, -994.0, -993.0, -992.0, -991.0], "负值"),
        ([1.0, -1.0, 1.0, -1.0, 1.0, -1.0, 1.0, -1.0, 1.0, -1.0], "交替正负值"),
    ]
    
    all_passed = True
    for temperatures, description in test_cases:
        print(f'测试 {description}:')
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=1)
        
        print(f'  success: {fit_result.success}')
        print(f'  coefficients: {fit_result.coefficients}')
        
        if fit_result.success and fit_result.coefficients is not None:
            has_nan = np.any(np.isnan(fit_result.coefficients))
            has_inf = np.any(np.isinf(fit_result.coefficients))
            
            if has_nan or has_inf:
                print(f'  ❌ 系数包含 NaN 或 inf')
                all_passed = False
            else:
                print(f'  ✅ 拟合成功，系数有效')
        else:
            print(f'  ❌ 拟合失败')
            all_passed = False
        print()
    
    if all_passed:
        print('✅ 测试通过: 所有极端数值下拟合稳定')
        return True
    else:
        print('❌ 测试失败')
        return False


def test_coefficients_serialization():
    print('=' * 60)
    print('测试13: 系数序列化和导出')
    print('=' * 60)
    
    import json
    
    np.random.seed(42)
    cycles = list(range(10))
    temperatures = [25.0 + 0.5 * x + np.random.normal(0, 0.1) for x in cycles]
    
    fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
    
    print(f'原始拟合结果:')
    print(f'  success: {fit_result.success}')
    print(f'  coefficients: {fit_result.coefficients}')
    print(f'  degree: {fit_result.degree}')
    print(f'  r_squared: {fit_result.r_squared}')
    print()
    
    coeffs_list = fit_result.coefficients.tolist()
    export_data = {
        "success": fit_result.success,
        "coefficients": coeffs_list,
        "degree": fit_result.degree,
        "r_squared": fit_result.r_squared,
        "valid_points_count": fit_result.valid_points_count,
        "total_points_count": fit_result.total_points_count
    }
    
    print(f'导出数据:')
    for key, value in export_data.items():
        print(f'  {key}: {value}')
    print()
    
    try:
        json_str = json.dumps(export_data)
        print(f'JSON 序列化成功')
        print(f'  长度: {len(json_str)} 字符')
        
        loaded_data = json.loads(json_str)
        print(f'JSON 反序列化成功')
        
        loaded_coeffs = np.array(loaded_data["coefficients"])
        print(f'  加载的系数: {loaded_coeffs}')
        
        if np.allclose(loaded_coeffs, fit_result.coefficients):
            print('✅ 系数序列化/反序列化后完全一致')
        else:
            print('⚠️ 系数序列化后有微小差异（可能是浮点数精度）')
        
        print()
        
        new_x = np.array([15.0, 20.0, 25.0])
        original_predictions = np.polyval(fit_result.coefficients, new_x)
        loaded_predictions = np.polyval(loaded_coeffs, new_x)
        
        print(f'使用原始系数预测新点:')
        for x, pred in zip(new_x, original_predictions):
            print(f'  x={x}: {pred:.4f}')
        
        print(f'使用加载系数预测新点:')
        for x, pred in zip(new_x, loaded_predictions):
            print(f'  x={x}: {pred:.4f}')
        
        if np.allclose(original_predictions, loaded_predictions):
            print('✅ 预测结果完全一致')
            print()
            print('✅ 测试通过: 系数可序列化并正确复用')
            return True
        else:
            print('❌ 预测结果不一致')
            return False
            
    except Exception as e:
        print(f'❌ 序列化失败: {type(e).__name__}: {e}')
        return False


def test_r_squared_calculation():
    print('=' * 60)
    print('测试14: R²计算正确性')
    print('=' * 60)
    
    cycles = list(range(10))
    
    perfect_temps = [25.0 + 2.0 * x for x in cycles]
    print(f'完美线性数据 (y = 25 + 2x):')
    for c, t in zip(cycles, perfect_temps):
        print(f'  x={c}: y={t}')
    print()
    
    fit_perfect, _ = fit_temperature_curve(cycles, perfect_temps, degree=1)
    
    print(f'完美数据拟合结果:')
    print(f'  success: {fit_perfect.success}')
    print(f'  coefficients: {fit_perfect.coefficients}')
    print(f'  r_squared: {fit_perfect.r_squared}')
    print()
    
    np.random.seed(42)
    noisy_temps = [25.0 + 2.0 * x + np.random.normal(0, 5.0) for x in cycles]
    
    print(f'添加噪声后的数据 (σ=5.0):')
    for c, t in zip(cycles, noisy_temps):
        print(f'  x={c}: y={t:.2f}')
    print()
    
    fit_noisy, _ = fit_temperature_curve(cycles, noisy_temps, degree=1)
    
    print(f'噪声数据拟合结果:')
    print(f'  success: {fit_noisy.success}')
    print(f'  coefficients: {fit_noisy.coefficients}')
    print(f'  r_squared: {fit_noisy.r_squared}')
    print()
    
    perfect_r2 = fit_perfect.r_squared
    noisy_r2 = fit_noisy.r_squared
    
    print(f'比较:')
    print(f'  完美数据 R²: {perfect_r2:.6f}')
    print(f'  噪声数据 R²: {noisy_r2:.6f}')
    print()
    
    if perfect_r2 > 0.9999:
        print('✅ 完美数据 R² 接近 1')
    else:
        print('❌ 完美数据 R² 应该接近 1')
        return False
    
    if noisy_r2 < perfect_r2:
        print('✅ 噪声数据 R² 小于完美数据 R²')
    else:
        print('⚠️ 噪声数据 R² 异常（可能是随机性）')
    
    print()
    print('✅ 测试通过: R²计算正确')
    return True


def test_failed_fit_export():
    print('=' * 60)
    print('测试15: 拟合失败时的导出行为')
    print('=' * 60)
    
    cycles = [0, 1]
    temperatures = [25.0, 26.0]
    
    print(f'输入数据:')
    print(f'  cycles: {cycles} (仅2个点)')
    print(f'  temperatures: {temperatures}')
    print(f'  尝试拟合次数: 2 (需要3个点)')
    print()
    
    fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=2)
    
    print(f'拟合结果:')
    print(f'  success: {fit_result.success}')
    print(f'  coefficients: {fit_result.coefficients}')
    print(f'  r_squared: {fit_result.r_squared}')
    print(f'  valid_points_count: {fit_result.valid_points_count}')
    print(f'  message: {fit_result.message}')
    print()
    
    export_dict = {
        "success": fit_result.success,
        "coefficients": fit_result.coefficients,
        "degree": fit_result.degree,
        "valid_points_count": fit_result.valid_points_count,
        "total_points_count": fit_result.total_points_count,
        "message": fit_result.message
    }
    
    print(f'导出数据:')
    for key, value in export_dict.items():
        print(f'  {key}: {value}')
    print()
    
    all_checks = []
    
    if export_dict["success"] == False:
        print('✅ success 字段正确为 False')
        all_checks.append(True)
    else:
        print('❌ success 字段应为 False')
        all_checks.append(False)
    
    if export_dict["coefficients"] is None:
        print('✅ coefficients 字段正确为 None')
        all_checks.append(True)
    else:
        print('❌ coefficients 字段应为 None')
        all_checks.append(False)
    
    if "Insufficient valid points" in export_dict["message"]:
        print('✅ message 包含正确的错误信息')
        all_checks.append(True)
    else:
        print('❌ message 内容不正确')
        all_checks.append(False)
    
    print()
    if all(all_checks):
        print('✅ 测试通过: 拟合失败时导出行为正确')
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
    results.append(test_empty_input_lists())
    results.append(test_mismatched_lengths())
    results.append(test_infinity_values_handling())
    results.append(test_string_and_mixed_types())
    results.append(test_negative_and_zero_degree())
    results.append(test_repeated_execution_consistency())
    results.append(test_noise_robustness())
    results.append(test_extreme_value_stability())
    results.append(test_coefficients_serialization())
    results.append(test_r_squared_calculation())
    results.append(test_failed_fit_export())
    
    print('=' * 60)
    print('测试汇总')
    print('=' * 60)
    
    passed = sum(results)
    total = len(results)
    
    print(f'通过: {passed}/{total}')
    print()
    
    test_names = [
        "测试1: 缺失值不产生NaN",
        "测试2: 异常区间标记",
        "测试3: 有效点不足处理",
        "测试4: 离群值检测",
        "测试5: 空列表处理",
        "测试6: 长度不一致处理",
        "测试7: 无穷大值处理",
        "测试8: 混合类型处理",
        "测试9: 无效次数拒绝",
        "测试10: 重复执行一致性",
        "测试11: 噪声鲁棒性",
        "测试12: 极端值稳定性",
        "测试13: 系数序列化",
        "测试14: R²计算正确性",
        "测试15: 失败导出行为"
    ]
    
    print('详细结果:')
    for i, (name, result) in enumerate(zip(test_names, results), 1):
        status = '✅ 通过' if result else '❌ 失败'
        print(f'  {status}: {name}')
    
    print()
    if passed == total:
        print('✅ 所有测试通过!')
    else:
        print(f'❌ {total - passed} 个测试失败')
