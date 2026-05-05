import numpy as np
import pytest
from src.simulation import (
    moving_average,
    preprocess_temperature_data,
    fit_temperature_curve,
    generate_error_report,
    DataPointStatus,
    FitResult,
    ErrorReport
)


def test_short_series():
    assert list(moving_average([1, 2], 3)) == [1, 2]


def test_moving_average_normal():
    result = moving_average([1, 2, 3, 4, 5], 3)
    expected = [2.0, 3.0, 4.0]
    np.testing.assert_array_almost_equal(result, expected)


class TestDataPreprocessing:
    def test_preprocess_with_none_values(self):
        cycles = [0, 1, 2, 3, 4, 5]
        temperatures = [25.0, None, 26.0, np.nan, 27.0, 28.0]
        
        all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
        
        assert len(all_points) == 6
        assert len(valid_points) == 4
        
        assert all_points[0].status == DataPointStatus.VALID
        assert all_points[1].status == DataPointStatus.MISSING
        assert all_points[2].status == DataPointStatus.VALID
        assert all_points[3].status == DataPointStatus.MISSING
        assert all_points[4].status == DataPointStatus.VALID
        assert all_points[5].status == DataPointStatus.VALID
        
        assert all_points[1].raw_value is None
        assert np.isnan(all_points[3].raw_value)

    def test_preprocess_with_outliers(self):
        cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        temperatures = [25.0, 25.1, 25.2, 25.3, 25.4, 25.5, 25.6, 25.7, 25.8, 100.0]
        
        all_points, valid_points = preprocess_temperature_data(cycles, temperatures, outlier_threshold=2.0)
        
        assert len(all_points) == 10
        assert len(valid_points) == 9
        assert all_points[9].status == DataPointStatus.OUTLIER

    def test_preprocess_all_missing(self):
        cycles = [0, 1, 2]
        temperatures = [None, np.nan, "invalid"]
        
        all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
        
        assert len(all_points) == 3
        assert len(valid_points) == 0
        assert all(p.status == DataPointStatus.MISSING for p in all_points)


class TestTemperatureFitting:
    def test_fit_with_normal_data(self):
        np.random.seed(42)
        cycles = list(range(10))
        true_coeffs = [0.1, 2.0, 25.0]
        temperatures = [
            true_coeffs[0] * x**2 + true_coeffs[1] * x + true_coeffs[2] + np.random.normal(0, 0.1)
            for x in cycles
        ]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=2)
        
        assert fit_result.success is True
        assert fit_result.coefficients is not None
        assert len(fit_result.coefficients) == 3
        assert fit_result.r_squared is not None
        assert fit_result.r_squared > 0.9
        assert fit_result.valid_points_count == 10
        assert fit_result.total_points_count == 10

    def test_fit_with_missing_values_not_naive(self):
        """测试缺失值不会让拟合结果变成 NaN"""
        cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        temperatures = [25.0, 26.0, None, 28.0, np.nan, 30.0, 31.0, 32.0, 33.0, 34.0]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        
        assert fit_result.success is True
        assert fit_result.coefficients is not None
        
        assert not np.any(np.isnan(fit_result.coefficients))
        
        assert fit_result.valid_points_count == 8
        assert fit_result.total_points_count == 10
        
        assert all_points[2].status == DataPointStatus.MISSING
        assert all_points[4].status == DataPointStatus.MISSING

    def test_fit_insufficient_valid_points(self):
        """测试有效点不足时的优雅处理"""
        cycles = [0, 1, 2, 3, 4]
        temperatures = [25.0, None, None, None, 29.0]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=2)
        
        assert fit_result.success is False
        assert fit_result.coefficients is None
        assert "Insufficient valid points" in fit_result.message
        assert fit_result.valid_points_count == 2
        assert fit_result.total_points_count == 5

    def test_fit_all_missing(self):
        """测试所有数据缺失时的处理"""
        cycles = [0, 1, 2]
        temperatures = [None, np.nan, "invalid"]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        
        assert fit_result.success is False
        assert "Insufficient valid points" in fit_result.message


class TestErrorReport:
    def test_error_report_with_normal_data(self):
        np.random.seed(42)
        cycles = list(range(10))
        temperatures = [25.0 + 0.5 * x + np.random.normal(0, 0.1) for x in cycles]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        error_report = generate_error_report(all_points, fit_result)
        
        assert isinstance(error_report, ErrorReport)
        assert not np.isnan(error_report.overall_rmse)
        assert not np.isnan(error_report.overall_mae)
        assert not np.isnan(error_report.r_squared)
        assert len(error_report.point_errors) == 10
        assert len(error_report.anomaly_intervals) == 0

    def test_error_report_marks_anomaly_intervals(self):
        """测试误差报告正确标记异常区间"""
        cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        temperatures = [
            25.0, 26.0, 27.0,
            None, None,
            30.0, 31.0,
            np.nan,
            33.0, 34.0
        ]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        error_report = generate_error_report(all_points, fit_result)
        
        assert len(error_report.anomaly_intervals) == 2
        
        interval1 = error_report.anomaly_intervals[0]
        assert interval1["type"] == "missing"
        assert interval1["start_index"] == 3
        assert interval1["end_index"] == 4
        assert interval1["count"] == 2
        
        interval2 = error_report.anomaly_intervals[1]
        assert interval2["type"] == "missing"
        assert interval2["start_index"] == 7
        assert interval2["end_index"] == 7
        assert interval2["count"] == 1
        
        for point_error in error_report.point_errors:
            if point_error["index"] in [3, 4, 7]:
                assert point_error["status"] == "missing"
            else:
                assert point_error["status"] == "valid"
                assert "actual" in point_error
                assert "predicted" in point_error
                assert "residual" in point_error

    def test_error_report_when_fit_fails(self):
        """测试拟合失败时误差报告仍能标记异常区间"""
        cycles = [0, 1, 2, 3, 4]
        temperatures = [25.0, None, None, None, 29.0]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=2)
        error_report = generate_error_report(all_points, fit_result)
        
        assert fit_result.success is False
        
        assert len(error_report.anomaly_intervals) == 1
        assert error_report.anomaly_intervals[0]["type"] == "missing"
        assert error_report.anomaly_intervals[0]["start_index"] == 1
        assert error_report.anomaly_intervals[0]["end_index"] == 3
        
        assert "Cannot generate error report" in error_report.summary

    def test_error_report_with_outliers(self):
        """测试误差报告标记离群值区间"""
        cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        temperatures = [25.0, 25.1, 25.2, 25.3, 25.4, 100.0, 25.6, 25.7, 25.8, 25.9]
        
        fit_result, all_points = fit_temperature_curve(
            cycles, temperatures, degree=1, outlier_threshold=2.0
        )
        error_report = generate_error_report(all_points, fit_result)
        
        outlier_intervals = [i for i in error_report.anomaly_intervals if i["type"] == "outlier"]
        assert len(outlier_intervals) == 1
        assert outlier_intervals[0]["start_index"] == 5
        assert outlier_intervals[0]["end_index"] == 5


class TestMissingValueBoundaryCases:
    """缺失值处理边界情况测试"""
    
    def test_empty_input_lists(self):
        """测试空列表输入"""
        cycles = []
        temperatures = []
        
        with pytest.raises(ValueError, match="Insufficient valid points"):
            fit_temperature_curve(cycles, temperatures, degree=1)
    
    def test_mismatched_lengths_raises_error(self):
        """测试列表长度不一致"""
        cycles = [0, 1, 2]
        temperatures = [25.0, 26.0]
        
        with pytest.raises(ValueError, match="cycles and temperatures must have the same length"):
            preprocess_temperature_data(cycles, temperatures)
    
    def test_infinity_values_treated_as_valid(self):
        """测试无穷大值处理 - 作为有效数值"""
        cycles = [0, 1, 2, 3, 4]
        temperatures = [25.0, float('inf'), 27.0, float('-inf'), 29.0]
        
        all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
        
        assert len(all_points) == 5
        assert all_points[1].status == DataPointStatus.VALID
        assert all_points[3].status == DataPointStatus.VALID
    
    def test_infinity_values_affect_fit(self):
        """测试包含inf值时的拟合行为"""
        cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        temperatures = [25.0 + 0.5 * x for x in cycles]
        temperatures[5] = float('inf')
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        
        assert fit_result.success is False or np.any(np.isinf(fit_result.coefficients)) or np.any(np.isnan(fit_result.coefficients))
    
    def test_string_values_treated_as_missing(self):
        """测试字符串类型值"""
        cycles = [0, 1, 2, 3]
        temperatures = [25.0, "26.0", 27.0, "invalid"]
        
        all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
        
        assert len(all_points) == 4
        assert all_points[0].status == DataPointStatus.VALID
        assert all_points[1].status == DataPointStatus.MISSING
        assert all_points[2].status == DataPointStatus.VALID
        assert all_points[3].status == DataPointStatus.MISSING
        assert len(valid_points) == 2
    
    def test_boolean_values_treated_as_valid(self):
        """测试布尔值 - 作为数值0/1处理"""
        cycles = [0, 1, 2, 3]
        temperatures = [25.0, True, False, 28.0]
        
        all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
        
        assert all_points[0].status == DataPointStatus.VALID
        assert all_points[1].status == DataPointStatus.VALID
        assert all_points[1].y == 1.0
        assert all_points[2].status == DataPointStatus.VALID
        assert all_points[2].y == 0.0
        assert all_points[3].status == DataPointStatus.VALID
    
    def test_mixed_invalid_types(self):
        """测试混合无效类型"""
        cycles = [0, 1, 2, 3, 4, 5, 6, 7]
        temperatures = [
            25.0,
            None,
            np.nan,
            "string",
            [],
            {},
            lambda x: x,
            32.0
        ]
        
        all_points, valid_points = preprocess_temperature_data(cycles, temperatures)
        
        assert len(all_points) == 8
        assert len(valid_points) == 2
        assert all_points[0].status == DataPointStatus.VALID
        assert all_points[7].status == DataPointStatus.VALID
        
        for i in [1, 2, 3, 4, 5, 6]:
            assert all_points[i].status == DataPointStatus.MISSING, f"index {i} should be MISSING"
    
    def test_numpy_array_input(self):
        """测试numpy数组作为输入"""
        cycles = np.array([0, 1, 2, 3, 4])
        temperatures = np.array([25.0, 26.0, np.nan, 28.0, 29.0])
        
        all_points, valid_points = preprocess_temperature_data(cycles.tolist(), temperatures.tolist())
        
        assert len(all_points) == 5
        assert len(valid_points) == 4
        assert all_points[2].status == DataPointStatus.MISSING
    
    def test_negative_degree_rejection(self):
        """测试负多项式次数"""
        cycles = [0, 1, 2, 3, 4]
        temperatures = [25.0, 26.0, 27.0, 28.0, 29.0]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=-1)
        
        assert fit_result.success is False
        assert "Degree must be at least 1" in fit_result.message
    
    def test_zero_degree_rejection(self):
        """测试零次多项式"""
        cycles = [0, 1, 2, 3, 4]
        temperatures = [25.0, 26.0, 27.0, 28.0, 29.0]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=0)
        
        assert fit_result.success is False
        assert "Degree must be at least 1" in fit_result.message


class TestFitStability:
    """拟合稳定性测试"""
    
    def test_repeated_execution_consistency(self):
        """测试重复执行一致性"""
        np.random.seed(42)
        cycles = list(range(20))
        temperatures = [25.0 + 0.5 * x + 0.1 * x**2 + np.random.normal(0, 0.5) for x in cycles]
        
        results = []
        for _ in range(5):
            fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
            results.append(fit_result)
        
        first_coeffs = results[0].coefficients
        for i, result in enumerate(results[1:], 1):
            assert result.success is True
            np.testing.assert_array_almost_equal(
                result.coefficients, first_coeffs,
                err_msg=f"第{i}次执行结果与第一次不一致"
            )
            assert result.r_squared == results[0].r_squared
    
    def test_noise_robustness(self):
        """测试噪声鲁棒性"""
        np.random.seed(123)
        cycles = list(range(30))
        true_coeffs = [0.02, 0.3, 25.0]
        
        base_temperatures = [
            true_coeffs[0] * x**2 + true_coeffs[1] * x + true_coeffs[2]
            for x in cycles
        ]
        
        noise_levels = [0.1, 0.5, 1.0, 2.0]
        r_squared_values = []
        
        for noise in noise_levels:
            np.random.seed(42)
            temperatures = [
                t + np.random.normal(0, noise) for t in base_temperatures
            ]
            fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
            
            assert fit_result.success is True
            r_squared_values.append(fit_result.r_squared)
        
        for i in range(len(r_squared_values) - 1):
            assert r_squared_values[i] >= r_squared_values[i + 1] or \
                   abs(r_squared_values[i] - r_squared_values[i + 1]) < 0.05, \
                   f"噪声增加时R²应该下降或保持稳定: {r_squared_values}"
    
    def test_extreme_value_stability(self):
        """测试极端数值稳定性"""
        cycles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
        
        test_cases = [
            ([0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], "极小值"),
            ([1e6, 1e6 + 1, 1e6 + 2, 1e6 + 3, 1e6 + 4, 1e6 + 5, 1e6 + 6, 1e6 + 7, 1e6 + 8, 1e6 + 9], "极大值"),
            ([-1000.0, -999.0, -998.0, -997.0, -996.0, -995.0, -994.0, -993.0, -992.0, -991.0], "负值"),
            ([1.0, -1.0, 1.0, -1.0, 1.0, -1.0, 1.0, -1.0, 1.0, -1.0], "交替值"),
        ]
        
        for temperatures, description in test_cases:
            fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=1)
            
            assert fit_result.success is True, f"{description}: 拟合应该成功"
            assert fit_result.coefficients is not None, f"{description}: 系数不应为None"
            assert not np.any(np.isnan(fit_result.coefficients)), f"{description}: 系数不应包含NaN"
            assert not np.any(np.isinf(fit_result.coefficients)), f"{description}: 系数不应包含inf"
    
    def test_near_perfect_fit_stability(self):
        """测试近乎完美拟合的稳定性"""
        cycles = list(range(10))
        
        perfect_temps = [25.0 + 2.0 * x + 0.1 * x**2 for x in cycles]
        
        fit_result, _ = fit_temperature_curve(cycles, perfect_temps, degree=2)
        
        assert fit_result.success is True
        assert fit_result.r_squared > 0.999
        
        np.testing.assert_array_almost_equal(
            fit_result.coefficients, [0.1, 2.0, 25.0], decimal=10
        )
    
    def test_constant_data_stability(self):
        """测试常数数据拟合"""
        cycles = list(range(10))
        temperatures = [25.0] * 10
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=1)
        
        assert fit_result.success is True
        
        assert abs(fit_result.coefficients[0]) < 1e-10, "斜率应该接近0"
        np.testing.assert_almost_equal(fit_result.coefficients[1], 25.0)
    
    def test_high_degree_fit_stability(self):
        """测试高次多项式拟合稳定性"""
        np.random.seed(42)
        cycles = list(range(15))
        
        true_coeffs = [0.001, -0.01, 0.1, 1.0, 25.0]
        temperatures = []
        for x in cycles:
            y = 0.0
            for i, coeff in enumerate(reversed(true_coeffs)):
                y += coeff * (x ** i)
            temperatures.append(y + np.random.normal(0, 0.01))
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=4)
        
        assert fit_result.success is True
        assert fit_result.coefficients is not None
        assert len(fit_result.coefficients) == 5
        assert not np.any(np.isnan(fit_result.coefficients))
        assert not np.any(np.isinf(fit_result.coefficients))


class TestParameterExport:
    """参数导出测试"""
    
    def test_fit_result_coefficients_format(self):
        """测试FitResult系数格式"""
        np.random.seed(42)
        cycles = list(range(10))
        temperatures = [25.0 + 0.5 * x + np.random.normal(0, 0.1) for x in cycles]
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        
        assert isinstance(fit_result.coefficients, np.ndarray)
        assert fit_result.coefficients.dtype in [np.float64, np.float32]
        assert len(fit_result.coefficients) == 3
        
        assert fit_result.coefficients[0] is not None
        assert fit_result.coefficients[1] is not None
        assert fit_result.coefficients[2] is not None
    
    def test_coefficients_can_be_serialized(self):
        """测试系数可序列化"""
        import json
        np.random.seed(42)
        cycles = list(range(10))
        temperatures = [25.0 + 0.5 * x + np.random.normal(0, 0.1) for x in cycles]
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        
        coeffs_list = fit_result.coefficients.tolist()
        serialized = json.dumps({
            "coefficients": coeffs_list,
            "degree": fit_result.degree,
            "r_squared": fit_result.r_squared,
            "success": fit_result.success
        })
        
        assert isinstance(serialized, str)
        assert len(serialized) > 0
        
        deserialized = json.loads(serialized)
        assert deserialized["success"] is True
        assert len(deserialized["coefficients"]) == 3
    
    def test_exported_coefficients_can_be_reused(self):
        """测试导出的系数可用于预测"""
        np.random.seed(42)
        cycles = list(range(10))
        temperatures = [25.0 + 2.0 * x + 0.1 * x**2 + np.random.normal(0, 0.5) for x in cycles]
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        
        exported_coeffs = fit_result.coefficients
        
        new_x = np.array([15.0, 20.0, 25.0])
        predictions = np.polyval(exported_coeffs, new_x)
        
        assert len(predictions) == 3
        assert not np.any(np.isnan(predictions))
        assert not np.any(np.isinf(predictions))
        
        expected_15 = 0.1 * 15**2 + 2.0 * 15 + 25.0
        assert abs(predictions[0] - expected_15) < 5.0
    
    def test_r_squared_calculation_correctness(self):
        """测试R²计算正确性"""
        cycles = list(range(10))
        perfect_temps = [25.0 + 2.0 * x for x in cycles]
        
        fit_result, _ = fit_temperature_curve(cycles, perfect_temps, degree=1)
        
        assert fit_result.r_squared > 0.9999
        
        np.random.seed(42)
        noisy_temps = [25.0 + 2.0 * x + np.random.normal(0, 5.0) for x in cycles]
        
        noisy_result, _ = fit_temperature_curve(cycles, noisy_temps, degree=1)
        
        assert noisy_result.r_squared < fit_result.r_squared
    
    def test_failed_fit_export_behavior(self):
        """测试拟合失败时的导出行为"""
        cycles = [0, 1]
        temperatures = [25.0, 26.0]
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        
        assert fit_result.success is False
        assert fit_result.coefficients is None
        assert fit_result.r_squared is None
        
        export_dict = {
            "success": fit_result.success,
            "coefficients": fit_result.coefficients,
            "degree": fit_result.degree,
            "valid_points": fit_result.valid_points_count,
            "message": fit_result.message
        }
        
        assert export_dict["success"] is False
        assert export_dict["coefficients"] is None
        assert "Insufficient valid points" in export_dict["message"]
    
    def test_error_report_export_format(self):
        """测试误差报告导出格式"""
        np.random.seed(42)
        cycles = list(range(10))
        temperatures = [25.0 + 0.5 * x + np.random.normal(0, 0.1) for x in cycles]
        
        fit_result, all_points = fit_temperature_curve(cycles, temperatures, degree=1)
        error_report = generate_error_report(all_points, fit_result)
        
        export_data = {
            "overall_rmse": error_report.overall_rmse,
            "overall_mae": error_report.overall_mae,
            "r_squared": error_report.r_squared,
            "anomaly_count": len(error_report.anomaly_intervals),
            "point_count": len(error_report.point_errors),
            "summary": error_report.summary
        }
        
        assert isinstance(export_data["overall_rmse"], float)
        assert isinstance(export_data["overall_mae"], float)
        assert isinstance(export_data["r_squared"], float)
        assert isinstance(export_data["anomaly_count"], int)
        assert isinstance(export_data["point_count"], int)
        assert isinstance(export_data["summary"], str)
        
        assert not np.isnan(export_data["overall_rmse"])
        assert not np.isnan(export_data["overall_mae"])
        assert not np.isnan(export_data["r_squared"])
    
    def test_coefficient_ordering(self):
        """测试系数顺序（高次到低次）"""
        cycles = list(range(10))
        temperatures = [3.0 * x**2 + 2.0 * x + 1.0 for x in cycles]
        
        fit_result, _ = fit_temperature_curve(cycles, temperatures, degree=2)
        
        np.testing.assert_array_almost_equal(
            fit_result.coefficients, [3.0, 2.0, 1.0], decimal=10
        )
        
        x_test = 5.0
        expected = 3.0 * x_test**2 + 2.0 * x_test + 1.0
        actual = np.polyval(fit_result.coefficients, x_test)
        np.testing.assert_almost_equal(actual, expected, decimal=10)
