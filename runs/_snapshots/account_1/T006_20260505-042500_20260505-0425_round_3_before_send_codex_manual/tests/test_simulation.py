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
