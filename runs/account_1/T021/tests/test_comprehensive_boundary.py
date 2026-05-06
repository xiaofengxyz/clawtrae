#!/usr/bin/env python3
"""
电池衰减仿真工具补充测试模块
测试缺失值处理边界、拟合稳定性和参数导出完整性
"""

import sys
import os
from pathlib import Path
import tempfile
import shutil
import json
import csv

sys.path.insert(0, str(Path(__file__).parent / 'src'))

import pytest
import numpy as np
from battery_simulator import (
    DegradationModel, TemperatureFitter, ErrorReport, ParameterExporter,
    IntervalStatus
)


class TestMissingValueBoundary:
    """测试缺失值处理的边界情况"""
    
    def setup_method(self):
        """每个测试方法执行前的初始化"""
        np.random.seed(42)
        self.test_cycles = np.linspace(0, 1000, 20)
        self.normal_cap = 0.3 * np.exp(-0.001 * self.test_cycles) + 0.7
    
    def test_cycles_array_with_nan(self):
        """测试循环次数数组包含 NaN"""
        model = DegradationModel()
        cycles_with_nan = self.test_cycles.copy()
        cycles_with_nan[5] = np.nan
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(cycles_with_nan, self.normal_cap)
        
        assert "NaN" in str(excinfo.value) or "循环次数数据" in str(excinfo.value)
    
    def test_cycles_array_with_inf(self):
        """测试循环次数数组包含 inf"""
        model = DegradationModel()
        cycles_with_inf = self.test_cycles.copy()
        cycles_with_inf[5] = np.inf
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(cycles_with_inf, self.normal_cap)
        
        assert "无穷大" in str(excinfo.value) or "inf" in str(excinfo.value) or "循环次数数据" in str(excinfo.value)
    
    def test_cycles_array_with_neg_inf(self):
        """测试循环次数数组包含 -inf"""
        model = DegradationModel()
        cycles_with_neginf = self.test_cycles.copy()
        cycles_with_neginf[5] = -np.inf
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(cycles_with_neginf, self.normal_cap)
        
        assert "无穷大" in str(excinfo.value) or "inf" in str(excinfo.value) or "循环次数数据" in str(excinfo.value)
    
    def test_all_capacities_nan(self):
        """测试容量数据全部为 NaN"""
        model = DegradationModel()
        all_nan_cap = np.full_like(self.test_cycles, np.nan)
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(self.test_cycles, all_nan_cap)
        
        assert "NaN" in str(excinfo.value)
    
    def test_all_cycles_nan(self):
        """测试循环次数数据全部为 NaN"""
        model = DegradationModel()
        all_nan_cycles = np.full_like(self.test_cycles, np.nan)
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(all_nan_cycles, self.normal_cap)
        
        assert "NaN" in str(excinfo.value)
    
    def test_all_capacities_inf(self):
        """测试容量数据全部为 inf"""
        model = DegradationModel()
        all_inf_cap = np.full_like(self.test_cycles, np.inf)
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(self.test_cycles, all_inf_cap)
        
        assert "无穷大" in str(excinfo.value) or "inf" in str(excinfo.value)
    
    def test_empty_arrays(self):
        """测试空数组"""
        model = DegradationModel()
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(np.array([]), np.array([]))
        
        assert "不足" in str(excinfo.value) or "数据点" in str(excinfo.value)
    
    def test_minimum_data_points(self):
        """测试最小数据点（刚好3个点）"""
        model = DegradationModel()
        min_cycles = np.array([0, 500, 1000])
        min_cap = 0.3 * np.exp(-0.001 * min_cycles) + 0.7
        
        params = model.fit(min_cycles, min_cap)
        
        assert len(params) == 3
        assert model._fitted_params is not None
    
    def test_less_than_minimum_data_points(self):
        """测试数据点不足（2个点）"""
        model = DegradationModel()
        few_cycles = np.array([0, 1000])
        few_cap = np.array([1.0, 0.8])
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(few_cycles, few_cap)
        
        assert "不足" in str(excinfo.value) or "至少需要" in str(excinfo.value)
    
    def test_single_data_point(self):
        """测试单个数据点"""
        model = DegradationModel()
        
        with pytest.raises(ValueError) as excinfo:
            model.fit([0], [1.0])
        
        assert "不足" in str(excinfo.value) or "数据点" in str(excinfo.value)
    
    def test_temperature_fitter_cycles_with_nan(self):
        """测试 TemperatureFitter 添加循环次数含 NaN 的区间"""
        fitter = TemperatureFitter()
        cycles_with_nan = self.test_cycles.copy()
        cycles_with_nan[5] = np.nan
        
        fitter.add_temperature_interval(
            label='循环次数异常',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles_with_nan,
            capacities=self.normal_cap
        )
        
        interval = fitter.get_temperature_interval('循环次数异常')
        assert interval.status == IntervalStatus.INVALID_DATA
        assert interval.error_message is not None
        assert "NaN" in interval.error_message or "循环次数" in interval.error_message
    
    def test_temperature_fitter_cycles_with_inf(self):
        """测试 TemperatureFitter 添加循环次数含 inf 的区间"""
        fitter = TemperatureFitter()
        cycles_with_inf = self.test_cycles.copy()
        cycles_with_inf[5] = np.inf
        
        fitter.add_temperature_interval(
            label='循环次数异常',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles_with_inf,
            capacities=self.normal_cap
        )
        
        interval = fitter.get_temperature_interval('循环次数异常')
        assert interval.status == IntervalStatus.INVALID_DATA
        assert interval.error_message is not None
    
    def test_temperature_fitter_all_nan_capacities(self):
        """测试 TemperatureFitter 添加全部为 NaN 的区间"""
        fitter = TemperatureFitter()
        all_nan_cap = np.full_like(self.test_cycles, np.nan)
        
        fitter.add_temperature_interval(
            label='全部NaN',
            min_temp=0.0,
            max_temp=25.0,
            cycles=self.test_cycles,
            capacities=all_nan_cap
        )
        
        interval = fitter.get_temperature_interval('全部NaN')
        assert interval.status == IntervalStatus.INVALID_DATA
        assert "NaN" in interval.error_message
    
    def test_multiple_nan_values(self):
        """测试多个 NaN 值"""
        model = DegradationModel()
        cap_with_multiple_nan = self.normal_cap.copy()
        cap_with_multiple_nan[3] = np.nan
        cap_with_multiple_nan[7] = np.nan
        cap_with_multiple_nan[12] = np.nan
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(self.test_cycles, cap_with_multiple_nan)
        
        assert "NaN" in str(excinfo.value)
    
    def test_mixed_nan_and_inf(self):
        """测试混合 NaN 和 inf"""
        model = DegradationModel()
        cap_mixed = self.normal_cap.copy()
        cap_mixed[3] = np.nan
        cap_mixed[7] = np.inf
        
        with pytest.raises(ValueError) as excinfo:
            model.fit(self.test_cycles, cap_mixed)
        
        assert "NaN" in str(excinfo.value) or "inf" in str(excinfo.value) or "无穷大" in str(excinfo.value)


class TestFittingStability:
    """测试拟合稳定性"""
    
    def setup_method(self):
        """每个测试方法执行前的初始化"""
        np.random.seed(42)
        self.test_cycles = np.linspace(0, 1000, 50)
        self.a_true = 0.3
        self.b_true = 0.001
        self.c_true = 0.7
        self.true_capacity = self.a_true * np.exp(-self.b_true * self.test_cycles) + self.c_true
    
    def test_multiple_runs_consistency(self):
        """测试多次运行拟合结果的一致性"""
        np.random.seed(42)
        noisy_cap = self.true_capacity + np.random.normal(0, 0.005, size=len(self.test_cycles))
        
        params_list = []
        for _ in range(5):
            model = DegradationModel()
            params = model.fit(self.test_cycles, noisy_cap)
            params_list.append(params)
        
        params_array = np.array(params_list)
        std_devs = np.std(params_array, axis=0)
        
        assert np.all(std_devs < 0.0001), f"多次运行结果不稳定，标准差: {std_devs}"
    
    def test_low_noise_stability(self):
        """测试低噪声下的拟合稳定性"""
        np.random.seed(42)
        low_noise_cap = self.true_capacity + np.random.normal(0, 0.001, size=len(self.test_cycles))
        
        model = DegradationModel()
        params = model.fit(self.test_cycles, low_noise_cap)
        
        assert abs(params[0] - self.a_true) < 0.05
        assert abs(params[1] - self.b_true) < 0.0005
        assert abs(params[2] - self.c_true) < 0.05
        
        r2 = self._calculate_r2(model, self.test_cycles, low_noise_cap)
        assert r2 > 0.95, f"R²过低: {r2}"
    
    def test_high_noise_stability(self):
        """测试高噪声下的拟合稳定性"""
        np.random.seed(42)
        high_noise_cap = self.true_capacity + np.random.normal(0, 0.05, size=len(self.test_cycles))
        
        model = DegradationModel()
        params = model.fit(self.test_cycles, high_noise_cap)
        
        assert not np.any(np.isnan(params))
        assert not np.any(np.isinf(params))
        
        r2 = self._calculate_r2(model, self.test_cycles, high_noise_cap)
        assert r2 > 0.5, f"高噪声下 R²过低: {r2}"
    
    def test_different_initial_guesses(self):
        """测试不同初始参数猜测"""
        np.random.seed(42)
        noisy_cap = self.true_capacity + np.random.normal(0, 0.005, size=len(self.test_cycles))
        
        initial_guesses = [
            [0.1, 0.0001, 0.5],
            [0.5, 0.01, 0.9],
            [0.3, 0.001, 0.7],
        ]
        
        params_results = []
        for p0 in initial_guesses:
            model = DegradationModel()
            params = model.fit(self.test_cycles, noisy_cap, p0=p0)
            params_results.append(params)
            
            assert not np.any(np.isnan(params))
            assert not np.any(np.isinf(params))
        
        params_array = np.array(params_results)
        std_devs = np.std(params_array, axis=0)
        
        assert np.all(std_devs < 0.01), f"不同初始猜测结果差异过大: {std_devs}"
    
    def test_extreme_value_data(self):
        """测试极端数值的数据"""
        extreme_cycles = np.linspace(0, 1e6, 20)
        extreme_cap = 0.3 * np.exp(-1e-6 * extreme_cycles) + 0.7
        
        model = DegradationModel()
        params = model.fit(extreme_cycles, extreme_cap)
        
        assert not np.any(np.isnan(params))
        assert not np.any(np.isinf(params))
        
        predictions = model.predict(extreme_cycles)
        assert np.all(predictions >= 0)
        assert np.all(predictions <= 2)
    
    def test_very_small_values(self):
        """测试非常小的数值"""
        small_cycles = np.linspace(0, 10, 10)
        small_cap = 0.003 * np.exp(-0.001 * small_cycles) + 0.007
        
        model = DegradationModel()
        params = model.fit(small_cycles, small_cap)
        
        assert not np.any(np.isnan(params))
        assert not np.any(np.isinf(params))
    
    def test_negative_cycles(self):
        """测试负的循环次数"""
        cycles_with_negative = np.array([-100, 0, 100, 200, 300])
        cap = 0.3 * np.exp(-0.001 * np.abs(cycles_with_negative)) + 0.7
        
        model = DegradationModel()
        params = model.fit(cycles_with_negative, cap)
        
        assert not np.any(np.isnan(params))
        assert not np.any(np.isinf(params))
    
    def test_power_law_model_stability(self):
        """测试幂律模型的拟合稳定性"""
        np.random.seed(42)
        a_true, b_true, c_true = 0.3, 0.5, 0.7
        true_cap = a_true * np.power(self.test_cycles + 1, -b_true) + c_true
        noisy_cap = true_cap + np.random.normal(0, 0.005, size=len(self.test_cycles))
        
        model = DegradationModel(model_type='power_law')
        params = model.fit(self.test_cycles, noisy_cap)
        
        assert not np.any(np.isnan(params))
        assert not np.any(np.isinf(params))
        assert len(params) == 3
        
        r2 = self._calculate_r2(model, self.test_cycles, noisy_cap)
        assert r2 > 0.9, f"幂律模型 R²过低: {r2}"
    
    def test_double_exponential_model_stability(self):
        """测试双指数模型的拟合稳定性"""
        np.random.seed(42)
        a1_true, b1_true = 0.2, 0.01
        a2_true, b2_true = 0.1, 0.001
        c_true = 0.7
        true_cap = (a1_true * np.exp(-b1_true * self.test_cycles) + 
                   a2_true * np.exp(-b2_true * self.test_cycles) + c_true)
        noisy_cap = true_cap + np.random.normal(0, 0.005, size=len(self.test_cycles))
        
        model = DegradationModel(model_type='double_exponential')
        params = model.fit(self.test_cycles, noisy_cap)
        
        assert not np.any(np.isnan(params))
        assert not np.any(np.isinf(params))
        assert len(params) == 5
        
        r2 = self._calculate_r2(model, self.test_cycles, noisy_cap)
        assert r2 > 0.85, f"双指数模型 R²过低: {r2}"
    
    def test_fit_result_no_nan_inf(self):
        """测试拟合结果不包含 NaN 或 inf"""
        np.random.seed(42)
        noisy_cap = self.true_capacity + np.random.normal(0, 0.005, size=len(self.test_cycles))
        
        model = DegradationModel()
        params = model.fit(self.test_cycles, noisy_cap)
        
        assert not np.any(np.isnan(params)), f"拟合参数包含 NaN: {params}"
        assert not np.any(np.isinf(params)), f"拟合参数包含 inf: {params}"
        
        param_errors = model.get_param_errors()
        assert not np.any(np.isnan(param_errors)), f"参数误差包含 NaN"
        assert not np.any(np.isinf(param_errors)), f"参数误差包含 inf"
    
    def test_predict_no_nan_inf(self):
        """测试预测结果不包含 NaN 或 inf"""
        np.random.seed(42)
        noisy_cap = self.true_capacity + np.random.normal(0, 0.005, size=len(self.test_cycles))
        
        model = DegradationModel()
        model.fit(self.test_cycles, noisy_cap)
        
        predictions = model.predict(self.test_cycles)
        assert not np.any(np.isnan(predictions)), "预测结果包含 NaN"
        assert not np.any(np.isinf(predictions)), "预测结果包含 inf"
    
    def _calculate_r2(self, model, cycles, actual):
        """辅助方法：计算 R²"""
        predicted = model.predict(cycles)
        ss_total = np.sum((actual - np.mean(actual)) ** 2)
        ss_residual = np.sum((actual - predicted) ** 2)
        if ss_total > 0:
            return 1 - (ss_residual / ss_total)
        return 0.0


class TestParameterExportCompleteness:
    """测试参数导出的完整性和边界情况"""
    
    def setup_method(self):
        """每个测试方法执行前的初始化"""
        self.temp_dir = tempfile.mkdtemp()
        np.random.seed(42)
        
        self.fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        capacities = 0.3 * np.exp(-0.001 * cycles) + 0.7 + np.random.normal(0, 0.01, size=20)
        
        self.fitter.add_temperature_interval(
            label='正常区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=capacities
        )
        self.fitter.fit_all_intervals()
        
        self.error_report = ErrorReport(fitter=self.fitter)
        self.error_report.calculate_all_intervals()
    
    def teardown_method(self):
        """每个测试方法执行后的清理"""
        shutil.rmtree(self.temp_dir)
    
    def test_export_to_dict_all_model_types(self):
        """测试所有模型类型的导出"""
        model_types = ['exponential', 'power_law', 'double_exponential']
        
        for model_type in model_types:
            fitter = TemperatureFitter(model_type=model_type)
            cycles = np.linspace(0, 1000, 20)
            
            if model_type == 'exponential':
                capacities = 0.3 * np.exp(-0.001 * cycles) + 0.7
            elif model_type == 'power_law':
                capacities = 0.3 * np.power(cycles + 1, -0.5) + 0.7
            else:
                capacities = 0.2 * np.exp(-0.01 * cycles) + 0.1 * np.exp(-0.001 * cycles) + 0.7
            
            fitter.add_temperature_interval(
                label=f'测试区间_{model_type}',
                min_temp=0.0,
                max_temp=25.0,
                cycles=cycles,
                capacities=capacities
            )
            fitter.fit_all_intervals()
            
            exporter = ParameterExporter(fitter=fitter)
            result = exporter.export_to_dict()
            
            assert 'version' in result
            assert 'model_info' in result
            assert 'error_metrics' in result
            assert result['model_info']['model_type'] == model_type
            assert len(result['model_info']['intervals']) == 1
            
            interval_info = result['model_info']['intervals'][0]
            assert 'fitted_parameters' in interval_info
            assert 'model_expression' in interval_info
            assert interval_info['fitted_parameters'] is not None
            assert "Not fitted" not in interval_info['model_expression']
    
    def test_export_with_anomalous_intervals(self):
        """测试包含异常区间时的导出"""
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
            label='数据无效区间',
            min_temp=25.0,
            max_temp=50.0,
            cycles=cycles,
            capacities=cap_with_nan
        )
        
        fitter.fit_all_intervals()
        
        error_report = ErrorReport(fitter=fitter)
        error_report.calculate_all_intervals()
        
        exporter = ParameterExporter(fitter=fitter, error_report=error_report)
        result = exporter.export_to_dict()
        
        assert len(result['model_info']['intervals']) == 2
        
        normal_found = False
        anomalous_found = False
        for interval in result['model_info']['intervals']:
            if interval['label'] == '正常区间':
                assert interval['fitted_parameters'] is not None
                normal_found = True
            elif interval['label'] == '数据无效区间':
                assert interval['fitted_parameters'] is None
                anomalous_found = True
        
        assert normal_found and anomalous_found
        
        summary_dict = error_report.export_summary_to_dict()
        assert 'normal_intervals' in summary_dict
        assert 'anomalous_intervals' in summary_dict
        assert len(summary_dict['normal_intervals']) == 1
        assert len(summary_dict['anomalous_intervals']) == 1
    
    def test_export_unfitted_intervals(self):
        """测试导出未拟合的区间"""
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        normal_cap = 0.3 * np.exp(-0.001 * cycles) + 0.7
        
        fitter.add_temperature_interval(
            label='未拟合区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=normal_cap
        )
        
        exporter = ParameterExporter(fitter=fitter)
        result = exporter.export_to_dict()
        
        interval_info = result['model_info']['intervals'][0]
        assert interval_info['fitted_parameters'] is None
        assert interval_info['model_expression'] == "Not fitted"
    
    def test_json_export_content_validation(self):
        """测试 JSON 导出内容的完整性"""
        exporter = ParameterExporter(fitter=self.fitter, error_report=self.error_report)
        json_path = os.path.join(self.temp_dir, 'test.json')
        exporter.export_to_json(json_path)
        
        assert os.path.exists(json_path)
        
        with open(json_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        assert 'version' in data
        assert data['version'] == '1.0'
        
        assert 'model_info' in data
        model_info = data['model_info']
        assert 'model_type' in model_info
        assert 'intervals' in model_info
        assert len(model_info['intervals']) == 1
        
        interval = model_info['intervals'][0]
        assert 'label' in interval
        assert 'min_temperature' in interval
        assert 'max_temperature' in interval
        assert 'data_points' in interval
        assert 'cycles' in interval
        assert 'capacities' in interval
        assert 'fitted_parameters' in interval
        assert 'model_expression' in interval
        
        assert 'error_metrics' in data
        error_metrics = data['error_metrics']
        assert '正常区间' in error_metrics
        
        metrics = error_metrics['正常区间']
        expected_keys = ['rmse', 'mae', 'mape_percent', 'r2', 'nrmse', 
                        'max_error', 'min_error', 'mean_error', 'std_error']
        for key in expected_keys:
            assert key in metrics
            assert isinstance(metrics[key], (int, float))
    
    def test_csv_export_content_validation(self):
        """测试 CSV 导出内容的完整性"""
        exporter = ParameterExporter(fitter=self.fitter)
        csv_path = os.path.join(self.temp_dir, 'params.csv')
        exporter.export_params_to_csv(csv_path)
        
        assert os.path.exists(csv_path)
        
        with open(csv_path, 'r', encoding='utf-8-sig') as f:
            reader = csv.reader(f)
            rows = list(reader)
        
        assert len(rows) >= 2
        
        headers = rows[0]
        expected_headers = ['温度区间', '最低温度', '最高温度', '数据点数', 
                           '参数_a', '参数_b', '参数_c', '模型表达式']
        for expected in expected_headers:
            assert expected in headers
        
        data_row = rows[1]
        assert data_row[0] == '正常区间'
        assert data_row[4] != ''
        assert data_row[5] != ''
        assert data_row[6] != ''
        assert 'exp' in data_row[7] or 'cycles' in data_row[7]
    
    def test_error_csv_export_validation(self):
        """测试误差 CSV 导出的完整性"""
        exporter = ParameterExporter(fitter=self.fitter, error_report=self.error_report)
        csv_path = os.path.join(self.temp_dir, 'errors.csv')
        exporter.export_errors_to_csv(csv_path)
        
        assert os.path.exists(csv_path)
        
        with open(csv_path, 'r', encoding='utf-8-sig') as f:
            reader = csv.reader(f)
            rows = list(reader)
        
        assert len(rows) >= 2
        
        headers = rows[0]
        expected_headers = ['温度区间', 'RMSE', 'MAE', 'MAPE(%)', 'R²', 'NRMSE',
                           '最大误差', '最小误差', '平均误差', '误差标准差']
        for expected in expected_headers:
            assert expected in headers
        
        data_row = rows[1]
        assert data_row[0] == '正常区间'
        for i in range(1, len(data_row)):
            assert data_row[i] != ''
            float(data_row[i])
    
    def test_parameter_text_report_all_model_types(self):
        """测试所有模型类型的参数文本报告"""
        model_configs = [
            ('exponential', '指数衰减模型', '参数_a'),
            ('power_law', '幂律衰减模型', '参数_a'),
            ('double_exponential', '双指数衰减模型', 'a1'),
        ]
        
        for model_type, _, param_key in model_configs:
            fitter = TemperatureFitter(model_type=model_type)
            cycles = np.linspace(0, 1000, 20)
            
            if model_type == 'exponential':
                capacities = 0.3 * np.exp(-0.001 * cycles) + 0.7
            elif model_type == 'power_law':
                capacities = 0.3 * np.power(cycles + 1, -0.5) + 0.7
            else:
                capacities = 0.2 * np.exp(-0.01 * cycles) + 0.1 * np.exp(-0.001 * cycles) + 0.7
            
            fitter.add_temperature_interval(
                label=f'测试_{model_type}',
                min_temp=0.0,
                max_temp=25.0,
                cycles=cycles,
                capacities=capacities
            )
            fitter.fit_all_intervals()
            
            exporter = ParameterExporter(fitter=fitter)
            report = exporter.generate_parameter_text_report()
            
            assert '电池衰减模型参数报告' in report
            assert f'测试_{model_type}' in report
            assert '拟合参数' in report
            assert '模型表达式' in report
            assert '温度范围' in report
            assert '数据点数' in report
    
    def test_export_without_fitter(self):
        """测试未设置 fitter 时的导出"""
        exporter = ParameterExporter()
        
        result = exporter.export_to_dict()
        assert 'model_info' in result
        assert result['model_info'] == {}
        
        report = exporter.generate_parameter_text_report()
        assert '未设置温度区间拟合器' in report
    
    def test_export_without_error_report(self):
        """测试未设置 error_report 时的导出"""
        exporter = ParameterExporter(fitter=self.fitter)
        
        result = exporter.export_to_dict()
        assert 'error_metrics' in result
        assert result['error_metrics'] == {}
    
    def test_export_errors_without_error_report(self):
        """测试未设置 error_report 时导出误差"""
        exporter = ParameterExporter(fitter=self.fitter)
        csv_path = os.path.join(self.temp_dir, 'errors.csv')
        
        with pytest.raises(RuntimeError) as excinfo:
            exporter.export_errors_to_csv(csv_path)
        
        assert "误差报告" in str(excinfo.value) or "error_report" in str(excinfo.value)
    
    def test_export_params_without_fitter(self):
        """测试未设置 fitter 时导出参数"""
        exporter = ParameterExporter()
        csv_path = os.path.join(self.temp_dir, 'params.csv')
        
        with pytest.raises(RuntimeError) as excinfo:
            exporter.export_params_to_csv(csv_path)
        
        assert "温度区间拟合器" in str(excinfo.value) or "fitter" in str(excinfo.value)
    
    def test_export_all_to_csv(self):
        """测试同时导出参数和误差"""
        exporter = ParameterExporter(fitter=self.fitter, error_report=self.error_report)
        params_csv = os.path.join(self.temp_dir, 'params.csv')
        errors_csv = os.path.join(self.temp_dir, 'errors.csv')
        
        exporter.export_all_to_csv(params_csv, errors_csv)
        
        assert os.path.exists(params_csv)
        assert os.path.exists(errors_csv)
    
    def test_export_creates_directory(self):
        """测试导出时自动创建目录"""
        exporter = ParameterExporter(fitter=self.fitter)
        nested_path = os.path.join(self.temp_dir, 'subdir', 'params.csv')
        
        exporter.export_params_to_csv(nested_path)
        
        assert os.path.exists(nested_path)
        assert os.path.isdir(os.path.join(self.temp_dir, 'subdir'))
    
    def test_set_fitter_and_error_report(self):
        """测试设置 fitter 和 error_report"""
        exporter = ParameterExporter()
        
        assert exporter._fitter is None
        assert exporter._error_report is None
        
        exporter.set_fitter(self.fitter)
        exporter.set_error_report(self.error_report)
        
        assert exporter._fitter is not None
        assert exporter._error_report is not None
        
        result = exporter.export_to_dict()
        assert 'model_info' in result
        assert len(result['model_info']['intervals']) == 1


def run_all_tests():
    """运行所有测试"""
    print("\n" + "=" * 60)
    print("补充测试套件 - 边界验证和稳定性测试")
    print("=" * 60 + "\n")
    
    test_classes = [
        TestMissingValueBoundary,
        TestFittingStability,
        TestParameterExportCompleteness,
    ]
    
    all_passed = True
    results = []
    
    for test_class in test_classes:
        print(f"\n{'=' * 60}")
        print(f"测试类: {test_class.__name__}")
        print(f"{'=' * 60}")
        
        test_instance = test_class()
        
        methods = [m for m in dir(test_class) if m.startswith('test_')]
        
        for method_name in methods:
            print(f"\n测试: {method_name}")
            print("-" * 60)
            
            try:
                if hasattr(test_instance, 'setup_method'):
                    test_instance.setup_method()
                
                method = getattr(test_class, method_name)
                method(test_instance)
                
                print("✓ 通过")
                results.append((f"{test_class.__name__}.{method_name}", True))
                
            except AssertionError as e:
                print(f"✗ 失败 - 断言错误: {e}")
                results.append((f"{test_class.__name__}.{method_name}", False))
                all_passed = False
            except Exception as e:
                print(f"✗ 失败 - 异常: {type(e).__name__}: {e}")
                import traceback
                traceback.print_exc()
                results.append((f"{test_class.__name__}.{method_name}", False))
                all_passed = False
            finally:
                if hasattr(test_instance, 'teardown_method'):
                    try:
                        test_instance.teardown_method()
                    except Exception:
                        pass
    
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
    
    if all_passed:
        print("\n✓ 所有补充测试通过！")
        return 0
    else:
        print("\n✗ 部分补充测试失败，请检查代码。")
        return 1


if __name__ == '__main__':
    sys.exit(run_all_tests())
