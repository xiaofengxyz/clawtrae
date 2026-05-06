"""
电池衰减仿真核心模块
包含电池衰减模型和按温度区间拟合功能
"""

import numpy as np
from scipy.optimize import curve_fit
from typing import Dict, List, Tuple, Optional, Union
from dataclasses import dataclass, field
from enum import Enum


class IntervalStatus(Enum):
    """温度区间状态枚举"""
    PENDING = "pending"
    FITTED = "fitted"
    FAILED = "failed"
    INVALID_DATA = "invalid_data"


@dataclass
class TemperatureInterval:
    """温度区间数据类"""
    min_temp: float
    max_temp: float
    label: str
    cycles: np.ndarray
    capacities: np.ndarray
    status: IntervalStatus = IntervalStatus.PENDING
    error_message: Optional[str] = None


class DegradationModel:
    """电池衰减模型类"""
    
    @staticmethod
    def exponential_decay(cycles: np.ndarray, a: float, b: float, c: float) -> np.ndarray:
        """
        指数衰减模型
        capacity = a * exp(-b * cycles) + c
        
        参数:
            cycles: 循环次数数组
            a: 衰减幅度参数
            b: 衰减速率参数
            c: 剩余容量下限
        
        返回:
            预测的容量数组
        """
        return a * np.exp(-b * cycles) + c
    
    @staticmethod
    def power_law_decay(cycles: np.ndarray, a: float, b: float, c: float) -> np.ndarray:
        """
        幂律衰减模型
        capacity = a * (cycles + 1)^(-b) + c
        
        参数:
            cycles: 循环次数数组
            a: 衰减幅度参数
            b: 衰减速率参数
            c: 剩余容量下限
        
        返回:
            预测的容量数组
        """
        return a * np.power(cycles + 1, -b) + c
    
    @staticmethod
    def double_exponential_decay(cycles: np.ndarray, a1: float, b1: float, 
                                  a2: float, b2: float, c: float) -> np.ndarray:
        """
        双指数衰减模型，用于模拟双阶段衰减
        capacity = a1 * exp(-b1 * cycles) + a2 * exp(-b2 * cycles) + c
        
        参数:
            cycles: 循环次数数组
            a1, b1: 第一阶段衰减参数
            a2, b2: 第二阶段衰减参数
            c: 剩余容量下限
        
        返回:
            预测的容量数组
        """
        return a1 * np.exp(-b1 * cycles) + a2 * np.exp(-b2 * cycles) + c
    
    def __init__(self, model_type: str = 'exponential'):
        """
        初始化衰减模型
        
        参数:
            model_type: 模型类型，可选 'exponential', 'power_law', 'double_exponential'
        """
        self.model_type = model_type
        self._set_model_function()
        self._fitted_params: Optional[Tuple] = None
        self._covariance: Optional[np.ndarray] = None
    
    def _set_model_function(self):
        """根据模型类型设置模型函数"""
        if self.model_type == 'exponential':
            self.model_func = self.exponential_decay
            self._default_p0 = [0.3, 0.001, 0.7]
        elif self.model_type == 'power_law':
            self.model_func = self.power_law_decay
            self._default_p0 = [0.3, 0.5, 0.7]
        elif self.model_type == 'double_exponential':
            self.model_func = self.double_exponential_decay
            self._default_p0 = [0.2, 0.01, 0.1, 0.001, 0.7]
        else:
            raise ValueError(f"未知模型类型: {self.model_type}")
    
    @staticmethod
    def _validate_data_array(arr: np.ndarray, name: str) -> None:
        """
        验证数据数组是否有效（不包含 NaN 或 inf）
        
        参数:
            arr: 待验证的数组
            name: 数组名称，用于错误信息
        
        抛出:
            ValueError: 如果数组包含 NaN 或 inf
        """
        if np.any(np.isnan(arr)):
            raise ValueError(f"{name} 包含 NaN 值，请检查数据")
        if np.any(np.isinf(arr)):
            raise ValueError(f"{name} 包含无穷大值，请检查数据")
    
    def fit(self, cycles: np.ndarray, capacities: np.ndarray, 
            p0: Optional[List[float]] = None, bounds: Optional[Tuple] = None) -> Tuple:
        """
        拟合衰减模型
        
        参数:
            cycles: 循环次数数组
            capacities: 容量数组 (归一化后的值，通常在 0.7-1.0 之间)
            p0: 初始参数猜测
            bounds: 参数边界，格式为 (min_values, max_values)
        
        返回:
            拟合参数
        """
        if len(cycles) != len(capacities):
            raise ValueError("循环次数数组和容量数组长度必须相等")
        
        if len(cycles) < 3:
            raise ValueError("数据点数量不足，至少需要3个点进行拟合")
        
        # 转换为 numpy 数组
        cycles = np.asarray(cycles, dtype=np.float64)
        capacities = np.asarray(capacities, dtype=np.float64)
        
        # 验证数据有效性（不包含 NaN 或 inf）
        self._validate_data_array(cycles, "循环次数数据")
        self._validate_data_array(capacities, "容量数据")
        
        # 设置初始参数和边界
        if p0 is None:
            p0 = self._default_p0
        
        if bounds is None:
            # 默认边界：所有参数非负
            if self.model_type == 'double_exponential':
                bounds = (0, [1.0, 1.0, 1.0, 1.0, 1.0])
            else:
                bounds = (0, [1.0, 1.0, 1.0])
        
        try:
            self._fitted_params, self._covariance = curve_fit(
                self.model_func, cycles, capacities, p0=p0, bounds=bounds
            )
        except Exception as e:
            raise RuntimeError(f"模型拟合失败: {e}")
        
        return self._fitted_params
    
    def predict(self, cycles: np.ndarray) -> np.ndarray:
        """
        预测容量
        
        参数:
            cycles: 循环次数数组
        
        返回:
            预测的容量数组
        """
        if self._fitted_params is None:
            raise RuntimeError("模型尚未拟合，请先调用 fit() 方法")
        
        cycles = np.asarray(cycles, dtype=np.float64)
        return self.model_func(cycles, *self._fitted_params)
    
    def get_params(self) -> Tuple:
        """获取拟合参数"""
        if self._fitted_params is None:
            raise RuntimeError("模型尚未拟合")
        return self._fitted_params
    
    def get_param_errors(self) -> np.ndarray:
        """获取参数标准误差"""
        if self._covariance is None:
            raise RuntimeError("模型尚未拟合")
        return np.sqrt(np.diag(self._covariance))


class TemperatureFitter:
    """按温度区间拟合衰减曲线的类"""
    
    def __init__(self, model_type: str = 'exponential'):
        """
        初始化温度区间拟合器
        
        参数:
            model_type: 衰减模型类型
        """
        self.model_type = model_type
        self._intervals: Dict[str, TemperatureInterval] = {}
        self._fitted_models: Dict[str, DegradationModel] = {}
        self._interval_params: Dict[str, Tuple] = {}
    
    def add_temperature_interval(self, label: str, min_temp: float, max_temp: float,
                                 cycles: np.ndarray, capacities: np.ndarray) -> None:
        """
        添加温度区间数据
        
        参数:
            label: 温度区间标签
            min_temp: 最低温度
            max_temp: 最高温度
            cycles: 循环次数数组
            capacities: 容量数组
        """
        if label in self._intervals:
            raise ValueError(f"温度区间 '{label}' 已存在")
        
        if min_temp >= max_temp:
            raise ValueError("最低温度必须小于最高温度")
        
        cycles = np.asarray(cycles, dtype=np.float64)
        capacities = np.asarray(capacities, dtype=np.float64)
        
        # 验证数据有效性
        status = IntervalStatus.PENDING
        error_msg = None
        
        try:
            DegradationModel._validate_data_array(cycles, f"区间 '{label}' 的循环次数数据")
            DegradationModel._validate_data_array(capacities, f"区间 '{label}' 的容量数据")
        except ValueError as e:
            status = IntervalStatus.INVALID_DATA
            error_msg = str(e)
        
        self._intervals[label] = TemperatureInterval(
            min_temp=min_temp,
            max_temp=max_temp,
            label=label,
            cycles=cycles,
            capacities=capacities,
            status=status,
            error_message=error_msg
        )
    
    def get_temperature_interval(self, label: str) -> TemperatureInterval:
        """获取指定温度区间的数据"""
        if label not in self._intervals:
            raise ValueError(f"温度区间 '{label}' 不存在")
        return self._intervals[label]
    
    def list_intervals(self) -> List[str]:
        """列出所有温度区间标签"""
        return list(self._intervals.keys())
    
    def fit_all_intervals(self, p0: Optional[Dict[str, List[float]]] = None,
                          bounds: Optional[Dict[str, Tuple]] = None) -> Dict[str, Tuple]:
        """
        拟合所有温度区间
        
        参数:
            p0: 各区间的初始参数，格式为 {label: [p0_values]}
            bounds: 各区间的参数边界，格式为 {label: (min, max)}
        
        返回:
            各区间的拟合参数（仅包含成功拟合的区间）
        """
        if not self._intervals:
            raise RuntimeError("没有添加任何温度区间数据")
        
        p0 = p0 or {}
        bounds = bounds or {}
        
        for label, interval in self._intervals.items():
            # 跳过已标记为无效数据的区间
            if interval.status == IntervalStatus.INVALID_DATA:
                continue
            
            model = DegradationModel(model_type=self.model_type)
            
            try:
                params = model.fit(
                    cycles=interval.cycles,
                    capacities=interval.capacities,
                    p0=p0.get(label),
                    bounds=bounds.get(label)
                )
                # 验证拟合参数是否有效
                if np.any(np.isnan(params)) or np.any(np.isinf(params)):
                    interval.status = IntervalStatus.FAILED
                    interval.error_message = f"拟合参数包含 NaN 或 inf"
                    continue
                
                self._fitted_models[label] = model
                self._interval_params[label] = params
                interval.status = IntervalStatus.FITTED
            except Exception as e:
                interval.status = IntervalStatus.FAILED
                interval.error_message = f"拟合失败: {e}"
        
        return self._interval_params
    
    def get_interval_status(self, label: str) -> IntervalStatus:
        """获取指定温度区间的状态"""
        if label not in self._intervals:
            raise ValueError(f"温度区间 '{label}' 不存在")
        return self._intervals[label].status
    
    def get_all_interval_statuses(self) -> Dict[str, IntervalStatus]:
        """获取所有温度区间的状态"""
        return {label: interval.status for label, interval in self._intervals.items()}
    
    def get_anomalous_intervals(self) -> Dict[str, str]:
        """
        获取异常区间及其错误信息
        
        返回:
            字典，键为区间标签，值为错误信息
        """
        anomalous = {}
        for label, interval in self._intervals.items():
            if interval.status in (IntervalStatus.FAILED, IntervalStatus.INVALID_DATA):
                anomalous[label] = interval.error_message or "未知错误"
        return anomalous
    
    def get_failed_intervals(self) -> Dict[str, str]:
        """获取拟合失败的区间"""
        return {label: interval.error_message or "拟合失败" 
                for label, interval in self._intervals.items() 
                if interval.status == IntervalStatus.FAILED}
    
    def get_invalid_data_intervals(self) -> Dict[str, str]:
        """获取数据无效的区间"""
        return {label: interval.error_message or "数据无效" 
                for label, interval in self._intervals.items() 
                if interval.status == IntervalStatus.INVALID_DATA}
    
    def predict_for_interval(self, label: str, cycles: np.ndarray) -> np.ndarray:
        """
        对指定温度区间进行预测
        
        参数:
            label: 温度区间标签
            cycles: 循环次数数组
        
        返回:
            预测的容量数组
        """
        if label not in self._fitted_models:
            raise ValueError(f"温度区间 '{label}' 尚未拟合")
        return self._fitted_models[label].predict(cycles)
    
    def get_interval_params(self, label: str) -> Tuple:
        """获取指定温度区间的拟合参数"""
        if label not in self._interval_params:
            raise ValueError(f"温度区间 '{label}' 尚未拟合")
        return self._interval_params[label]
    
    def get_all_params(self) -> Dict[str, Tuple]:
        """获取所有温度区间的拟合参数"""
        return dict(self._interval_params)
    
    def get_fitted_model(self, label: str) -> DegradationModel:
        """获取指定温度区间的拟合模型"""
        if label not in self._fitted_models:
            raise ValueError(f"温度区间 '{label}' 尚未拟合")
        return self._fitted_models[label]
