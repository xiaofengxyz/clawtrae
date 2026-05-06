"""
电池衰减仿真工具测试模块
使用 pytest 框架进行单元测试和集成测试
"""

import sys
import os
from pathlib import Path
import tempfile
import shutil

# 添加 src 目录到 Python 路径
sys.path.insert(0, str(Path(__file__).parent.parent / 'src'))

import pytest
import numpy as np
from battery_simulator import (
    DegradationModel, TemperatureFitter, ErrorReport, ParameterExporter,
    BatterySimulatorError, DataValidationError, ModelFittingError, IntervalError
)


class TestDegradationModel:
    """测试 DegradationModel 类"""
    
    def setup_method(self):
        """每个测试方法执行前的初始化"""
        np.random.seed(42)
        self.test_cycles = np.linspace(0, 1000, 20)
        # 生成测试数据：指数衰减 + 噪声
        self.a_true = 0.3
        self.b_true = 0.001
        self.c_true = 0.7
        self.true_capacity = self.a_true * np.exp(-self.b_true * self.test_cycles) + self.c_true
        self.noisy_capacity = self.true_capacity + np.random.normal(0, 0.01, size=len(self.test_cycles))
    
    def test_initialization_default(self):
        """测试默认初始化"""
        model = DegradationModel()
        assert model.model_type == 'exponential'
        assert model._fitted_params is None
    
    def test_initialization_power_law(self):
        """测试幂律模型初始化"""
        model = DegradationModel(model_type='power_law')
        assert model.model_type == 'power_law'
    
    def test_initialization_double_exponential(self):
        """测试双指数模型初始化"""
        model = DegradationModel(model_type='double_exponential')
        assert model.model_type == 'double_exponential'
    
    def test_initialization_invalid_type(self):
        """测试无效模型类型"""
        with pytest.raises(ValueError):
            DegradationModel(model_type='invalid_type')
    
    def test_fit_successful(self):
        """测试成功拟合"""
        model = DegradationModel()
        params = model.fit(self.test_cycles, self.noisy_capacity)
        
        assert model._fitted_params is not None
        assert len(params) == 3
        # 检查拟合参数是否接近真实值
        assert abs(params[0] - self.a_true) < 0.1
        assert abs(params[1] - self.b_true) < 0.001
        assert abs(params[2] - self.c_true) < 0.1
    
    def test_fit_data_length_mismatch(self):
        """测试数据长度不匹配"""
        model = DegradationModel()
        with pytest.raises(ValueError):
            model.fit(self.test_cycles, self.noisy_capacity[:-1])
    
    def test_fit_insufficient_data(self):
        """测试数据点不足"""
        model = DegradationModel()
        with pytest.raises(ValueError):
            model.fit([0, 1], [1.0, 0.99])
    
    def test_predict_before_fit(self):
        """测试拟合前预测"""
        model = DegradationModel()
        with pytest.raises(RuntimeError):
            model.predict([0, 100])
    
    def test_predict_after_fit(self):
        """测试拟合后预测"""
        model = DegradationModel()
        model.fit(self.test_cycles, self.noisy_capacity)
        
        predictions = model.predict(self.test_cycles)
        assert len(predictions) == len(self.test_cycles)
        # 检查预测值是否在合理范围内
        assert np.all(predictions >= 0.6)
        assert np.all(predictions <= 1.1)
    
    def test_get_params_before_fit(self):
        """测试拟合前获取参数"""
        model = DegradationModel()
        with pytest.raises(RuntimeError):
            model.get_params()
    
    def test_get_params_after_fit(self):
        """测试拟合后获取参数"""
        model = DegradationModel()
        model.fit(self.test_cycles, self.noisy_capacity)
        
        params = model.get_params()
        assert len(params) == 3
        assert all(isinstance(p, float) for p in params)
    
    def test_exponential_decay_function(self):
        """测试指数衰减函数"""
        result = DegradationModel.exponential_decay(np.array([0, 100, 1000]), 0.3, 0.001, 0.7)
        assert len(result) == 3
        # 在 0 次循环时，容量应为 a + c
        assert abs(result[0] - 1.0) < 0.01
    
    def test_power_law_decay_function(self):
        """测试幂律衰减函数"""
        result = DegradationModel.power_law_decay(np.array([0, 100, 1000]), 0.3, 0.5, 0.7)
        assert len(result) == 3
        # 在 0 次循环时，容量应为 a * (0+1)^(-b) + c = a + c
        assert abs(result[0] - 1.0) < 0.01


class TestTemperatureFitter:
    """测试 TemperatureFitter 类"""
    
    def setup_method(self):
        """每个测试方法执行前的初始化"""
        np.random.seed(42)
        self.test_cycles = np.linspace(0, 1000, 20)
        # 生成不同温度区间的测试数据
        self.low_temp_cap = 0.35 * np.exp(-0.0008 * self.test_cycles) + 0.65 + np.random.normal(0, 0.015, size=20)
        self.normal_temp_cap = 0.28 * np.exp(-0.0005 * self.test_cycles) + 0.72 + np.random.normal(0, 0.01, size=20)
        self.high_temp_cap = 0.25 * np.exp(-0.0012 * self.test_cycles) + 0.75 + np.random.normal(0, 0.012, size=20)
    
    def test_initialization(self):
        """测试初始化"""
        fitter = TemperatureFitter()
        assert fitter.model_type == 'exponential'
        assert len(fitter._intervals) == 0
    
    def test_add_temperature_interval(self):
        """测试添加温度区间"""
        fitter = TemperatureFitter()
        fitter.add_temperature_interval(
            label='低温',
            min_temp=-10.0,
            max_temp=10.0,
            cycles=self.test_cycles,
            capacities=self.low_temp_cap
        )
        
        assert '低温' in fitter.list_intervals()
        interval = fitter.get_temperature_interval('低温')
        assert interval.min_temp == -10.0
        assert interval.max_temp == 10.0
    
    def test_add_duplicate_interval(self):
        """测试添加重复区间"""
        fitter = TemperatureFitter()
        fitter.add_temperature_interval(
            label='低温',
            min_temp=-10.0,
            max_temp=10.0,
            cycles=self.test_cycles,
            capacities=self.low_temp_cap
        )
        
        with pytest.raises(ValueError):
            fitter.add_temperature_interval(
                label='低温',
                min_temp=-10.0,
                max_temp=10.0,
                cycles=self.test_cycles,
                capacities=self.low_temp_cap
            )
    
    def test_add_invalid_temperature_range(self):
        """测试无效温度范围"""
        fitter = TemperatureFitter()
        with pytest.raises(ValueError):
            fitter.add_temperature_interval(
                label='无效',
                min_temp=20.0,
                max_temp=10.0,
                cycles=self.test_cycles,
                capacities=self.low_temp_cap
            )
    
    def test_get_nonexistent_interval(self):
        """测试获取不存在的区间"""
        fitter = TemperatureFitter()
        with pytest.raises(ValueError):
            fitter.get_temperature_interval('不存在')
    
    def test_fit_all_intervals(self):
        """测试拟合所有区间"""
        fitter = TemperatureFitter()
        fitter.add_temperature_interval(
            label='低温',
            min_temp=-10.0,
            max_temp=10.0,
            cycles=self.test_cycles,
            capacities=self.low_temp_cap
        )
        fitter.add_temperature_interval(
            label='常温',
            min_temp=10.0,
            max_temp=30.0,
            cycles=self.test_cycles,
            capacities=self.normal_temp_cap
        )
        
        params = fitter.fit_all_intervals()
        
        assert len(params) == 2
        assert '低温' in params
        assert '常温' in params
        assert len(params['低温']) == 3
        assert len(params['常温']) == 3
    
    def test_fit_without_intervals(self):
        """测试无区间时拟合"""
        fitter = TemperatureFitter()
        with pytest.raises(RuntimeError):
            fitter.fit_all_intervals()
    
    def test_predict_for_interval(self):
        """测试区间预测"""
        fitter = TemperatureFitter()
        fitter.add_temperature_interval(
            label='低温',
            min_temp=-10.0,
            max_temp=10.0,
            cycles=self.test_cycles,
            capacities=self.low_temp_cap
        )
        fitter.fit_all_intervals()
        
        predictions = fitter.predict_for_interval('低温', [0, 500, 1000])
        assert len(predictions) == 3
    
    def test_predict_for_unfitted_interval(self):
        """测试未拟合区间的预测"""
        fitter = TemperatureFitter()
        fitter.add_temperature_interval(
            label='低温',
            min_temp=-10.0,
            max_temp=10.0,
            cycles=self.test_cycles,
            capacities=self.low_temp_cap
        )
        
        with pytest.raises(ValueError):
            fitter.predict_for_interval('低温', [0, 500])
    
    def test_get_all_params(self):
        """测试获取所有参数"""
        fitter = TemperatureFitter()
        fitter.add_temperature_interval(
            label='低温',
            min_temp=-10.0,
            max_temp=10.0,
            cycles=self.test_cycles,
            capacities=self.low_temp_cap
        )
        fitter.fit_all_intervals()
        
        all_params = fitter.get_all_params()
        assert len(all_params) == 1
        assert '低温' in all_params


class TestErrorReport:
    """测试 ErrorReport 类"""
    
    def setup_method(self):
        """每个测试方法执行前的初始化"""
        np.random.seed(42)
        self.actual = np.array([1.0, 0.98, 0.95, 0.92, 0.90])
        self.predicted = np.array([0.99, 0.97, 0.96, 0.91, 0.91])
    
    def test_calculate_metrics(self):
        """测试计算误差指标"""
        metrics = ErrorReport.calculate_metrics(self.actual, self.predicted)
        
        # 检查所有指标是否被计算
        assert metrics.rmse >= 0
        assert metrics.mae >= 0
        assert metrics.mape >= 0
        # R² 应该在合理范围内
        assert -1 <= metrics.r2 <= 1
    
    def test_calculate_metrics_length_mismatch(self):
        """测试长度不匹配"""
        with pytest.raises(ValueError):
            ErrorReport.calculate_metrics(self.actual, self.predicted[:-1])
    
    def test_calculate_metrics_with_zero_actual(self):
        """测试实际值为零的情况"""
        actual_with_zero = np.array([0, 0.98, 0.95])
        predicted = np.array([0.1, 0.97, 0.96])
        
        # 不应该抛出异常
        metrics = ErrorReport.calculate_metrics(actual_with_zero, predicted)
        assert metrics.mape is not np.nan  # 可能是 inf，但不应该是 nan
    
    def test_generate_summary_report(self):
        """测试生成汇总报告"""
        # 创建一个有数据的 ErrorReport
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        capacities = 0.3 * np.exp(-0.001 * cycles) + 0.7 + np.random.normal(0, 0.01, size=20)
        
        fitter.add_temperature_interval(
            label='测试区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=capacities
        )
        fitter.fit_all_intervals()
        
        error_report = ErrorReport(fitter=fitter)
        error_report.calculate_all_intervals()
        
        report = error_report.generate_summary_report()
        assert '测试区间' in report
        assert 'RMSE' in report
        assert 'R²' in report
    
    def test_generate_detailed_report(self):
        """测试生成详细报告"""
        # 创建一个有数据的 ErrorReport
        fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        capacities = 0.3 * np.exp(-0.001 * cycles) + 0.7 + np.random.normal(0, 0.01, size=20)
        
        fitter.add_temperature_interval(
            label='测试区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=capacities
        )
        fitter.fit_all_intervals()
        
        error_report = ErrorReport(fitter=fitter)
        error_report.calculate_all_intervals()
        
        report = error_report.generate_detailed_report('测试区间')
        assert '测试区间' in report
        assert '残差统计' in report
        assert '平均误差' in report


class TestParameterExporter:
    """测试 ParameterExporter 类"""
    
    def setup_method(self):
        """每个测试方法执行前的初始化"""
        self.temp_dir = tempfile.mkdtemp()
        np.random.seed(42)
        
        # 创建测试数据
        self.fitter = TemperatureFitter()
        cycles = np.linspace(0, 1000, 20)
        capacities = 0.3 * np.exp(-0.001 * cycles) + 0.7 + np.random.normal(0, 0.01, size=20)
        
        self.fitter.add_temperature_interval(
            label='测试区间',
            min_temp=0.0,
            max_temp=25.0,
            cycles=cycles,
            capacities=capacities
        )
        self.fitter.fit_all_intervals()
        
        # 创建误差报告
        self.error_report = ErrorReport(fitter=self.fitter)
        self.error_report.calculate_all_intervals()
    
    def teardown_method(self):
        """每个测试方法执行后的清理"""
        shutil.rmtree(self.temp_dir)
    
    def test_initialization(self):
        """测试初始化"""
        exporter = ParameterExporter()
        assert exporter._fitter is None
        assert exporter._error_report is None
    
    def test_initialization_with_parameters(self):
        """测试带参数初始化"""
        exporter = ParameterExporter(fitter=self.fitter, error_report=self.error_report)
        assert exporter._fitter is not None
        assert exporter._error_report is not None
    
    def test_export_to_dict(self):
        """测试导出为字典"""
        exporter = ParameterExporter(fitter=self.fitter, error_report=self.error_report)
        result = exporter.export_to_dict()
        
        assert 'version' in result
        assert 'model_info' in result
        assert 'error_metrics' in result
        assert '测试区间' in result['model_info']['intervals'][0]['label']
    
    def test_export_to_json(self):
        """测试导出为 JSON"""
        exporter = ParameterExporter(fitter=self.fitter, error_report=self.error_report)
        json_path = os.path.join(self.temp_dir, 'test_output.json')
        
        exporter.export_to_json(json_path)
        
        # 检查文件是否存在
        assert os.path.exists(json_path)
        
        # 检查文件内容
        import json
        with open(json_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        assert 'version' in data
        assert 'model_info' in data
    
    def test_export_params_to_csv(self):
        """测试导出参数为 CSV"""
        exporter = ParameterExporter(fitter=self.fitter)
        csv_path = os.path.join(self.temp_dir, 'params.csv')
        
        exporter.export_params_to_csv(csv_path)
        
        assert os.path.exists(csv_path)
    
    def test_export_errors_to_csv(self):
        """测试导出误差为 CSV"""
        exporter = ParameterExporter(fitter=self.fitter, error_report=self.error_report)
        csv_path = os.path.join(self.temp_dir, 'errors.csv')
        
        exporter.export_errors_to_csv(csv_path)
        
        assert os.path.exists(csv_path)
    
    def test_generate_parameter_text_report(self):
        """测试生成参数文本报告"""
        exporter = ParameterExporter(fitter=self.fitter)
        report = exporter.generate_parameter_text_report()
        
        assert '测试区间' in report
        assert '模型表达式' in report
        assert '拟合参数' in report


class TestExceptions:
    """测试异常类"""
    
    def test_battery_simulator_error(self):
        """测试基础异常"""
        with pytest.raises(BatterySimulatorError):
            raise BatterySimulatorError("测试错误")
    
    def test_data_validation_error(self):
        """测试数据验证错误"""
        with pytest.raises(BatterySimulatorError):
            raise DataValidationError("数据验证失败")
    
    def test_model_fitting_error(self):
        """测试模型拟合错误"""
        with pytest.raises(BatterySimulatorError):
            raise ModelFittingError("拟合失败")
    
    def test_interval_error(self):
        """测试区间错误"""
        with pytest.raises(BatterySimulatorError):
            raise IntervalError("区间错误")


class TestIntegration:
    """集成测试"""
    
    def test_full_workflow(self):
        """测试完整工作流程"""
        np.random.seed(42)
        
        # 1. 准备数据
        cycles = np.linspace(0, 1000, 20)
        low_temp_cap = 0.35 * np.exp(-0.0008 * cycles) + 0.65 + np.random.normal(0, 0.015, size=20)
        normal_temp_cap = 0.28 * np.exp(-0.0005 * cycles) + 0.72 + np.random.normal(0, 0.01, size=20)
        
        # 2. 创建拟合器
        fitter = TemperatureFitter()
        fitter.add_temperature_interval(
            label='低温',
            min_temp=-10.0,
            max_temp=10.0,
            cycles=cycles,
            capacities=low_temp_cap
        )
        fitter.add_temperature_interval(
            label='常温',
            min_temp=10.0,
            max_temp=30.0,
            cycles=cycles,
            capacities=normal_temp_cap
        )
        
        # 3. 拟合
        params = fitter.fit_all_intervals()
        assert len(params) == 2
        
        # 4. 误差分析
        error_report = ErrorReport(fitter=fitter)
        metrics = error_report.calculate_all_intervals()
        assert len(metrics) == 2
        
        # 5. 生成报告
        summary_report = error_report.generate_summary_report()
        assert '低温' in summary_report
        assert '常温' in summary_report
        
        # 6. 预测
        predictions_low = fitter.predict_for_interval('低温', [0, 500, 1000])
        predictions_normal = fitter.predict_for_interval('常温', [0, 500, 1000])
        
        assert len(predictions_low) == 3
        assert len(predictions_normal) == 3
        
        # 验证预测值在合理范围内
        assert all(0.6 <= p <= 1.1 for p in predictions_low)
        assert all(0.6 <= p <= 1.1 for p in predictions_normal)


if __name__ == '__main__':
    pytest.main([__file__, '-v'])
