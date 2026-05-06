"""
误差报告模块
用于计算和生成拟合误差的详细报告
"""

import numpy as np
from typing import Dict, List, Tuple, Optional
from dataclasses import dataclass
from .core import TemperatureFitter, DegradationModel, IntervalStatus


@dataclass
class ErrorMetrics:
    """误差指标数据类"""
    rmse: float
    mae: float
    mape: float
    r2: float
    nrmse: float
    max_error: float
    min_error: float
    mean_error: float
    std_error: float


@dataclass
class AnomalousIntervalInfo:
    """异常区间信息"""
    label: str
    status: IntervalStatus
    error_message: str


class ErrorReport:
    """误差报告类"""
    
    def __init__(self, fitter: Optional[TemperatureFitter] = None):
        """
        初始化误差报告
        
        参数:
            fitter: 温度区间拟合器实例（可选）
        """
        self._fitter = fitter
        self._interval_errors: Dict[str, ErrorMetrics] = {}
        self._residuals: Dict[str, np.ndarray] = {}
        self._anomalous_intervals: Dict[str, AnomalousIntervalInfo] = {}
    
    def set_fitter(self, fitter: TemperatureFitter) -> None:
        """设置温度区间拟合器"""
        self._fitter = fitter
    
    @staticmethod
    def calculate_metrics(actual: np.ndarray, predicted: np.ndarray) -> ErrorMetrics:
        """
        计算误差指标
        
        参数:
            actual: 实际值数组
            predicted: 预测值数组
        
        返回:
            ErrorMetrics 对象，包含各种误差指标
        """
        if len(actual) != len(predicted):
            raise ValueError("实际值数组和预测值数组长度必须相等")
        
        actual = np.asarray(actual, dtype=np.float64)
        predicted = np.asarray(predicted, dtype=np.float64)
        
        # 计算残差
        residuals = actual - predicted
        
        # RMSE (均方根误差)
        rmse = np.sqrt(np.mean(residuals ** 2))
        
        # MAE (平均绝对误差)
        mae = np.mean(np.abs(residuals))
        
        # MAPE (平均绝对百分比误差)
        # 避免除以零
        mask = actual != 0
        if np.any(mask):
            mape = np.mean(np.abs(residuals[mask] / actual[mask])) * 100
        else:
            mape = np.inf
        
        # R² (决定系数)
        ss_total = np.sum((actual - np.mean(actual)) ** 2)
        ss_residual = np.sum(residuals ** 2)
        if ss_total > 0:
            r2 = 1 - (ss_residual / ss_total)
        else:
            r2 = 0.0
        
        # NRMSE (归一化均方根误差)
        actual_range = np.max(actual) - np.min(actual)
        if actual_range > 0:
            nrmse = rmse / actual_range
        else:
            nrmse = rmse
        
        # 最大误差、最小误差、平均误差、误差标准差
        max_error = np.max(residuals)
        min_error = np.min(residuals)
        mean_error = np.mean(residuals)
        std_error = np.std(residuals)
        
        return ErrorMetrics(
            rmse=rmse,
            mae=mae,
            mape=mape,
            r2=r2,
            nrmse=nrmse,
            max_error=max_error,
            min_error=min_error,
            mean_error=mean_error,
            std_error=std_error
        )
    
    def calculate_for_interval(self, label: str) -> ErrorMetrics:
        """
        计算指定温度区间的误差指标
        
        参数:
            label: 温度区间标签
        
        返回:
            ErrorMetrics 对象
        """
        if self._fitter is None:
            raise RuntimeError("未设置温度区间拟合器，请先调用 set_fitter()")
        
        # 获取原始数据
        interval = self._fitter.get_temperature_interval(label)
        actual = interval.capacities
        
        # 计算预测值
        predicted = self._fitter.predict_for_interval(label, interval.cycles)
        
        # 计算误差指标
        metrics = self.calculate_metrics(actual, predicted)
        
        # 保存结果
        self._interval_errors[label] = metrics
        self._residuals[label] = actual - predicted
        
        return metrics
    
    def calculate_all_intervals(self) -> Dict[str, ErrorMetrics]:
        """
        计算所有温度区间的误差指标
        
        返回:
            各区间的误差指标字典（仅包含成功拟合的区间）
        """
        if self._fitter is None:
            raise RuntimeError("未设置温度区间拟合器")
        
        # 收集异常区间信息
        self._anomalous_intervals = {}
        anomalous = self._fitter.get_anomalous_intervals()
        for label, error_msg in anomalous.items():
            interval = self._fitter.get_temperature_interval(label)
            self._anomalous_intervals[label] = AnomalousIntervalInfo(
                label=label,
                status=interval.status,
                error_message=error_msg
            )
        
        # 只计算正常区间的误差
        intervals = self._fitter.list_intervals()
        for label in intervals:
            interval = self._fitter.get_temperature_interval(label)
            if interval.status == IntervalStatus.FITTED:
                self.calculate_for_interval(label)
        
        return dict(self._interval_errors)
    
    def get_anomalous_intervals(self) -> Dict[str, AnomalousIntervalInfo]:
        """获取所有异常区间信息"""
        return dict(self._anomalous_intervals)
    
    def has_anomalous_intervals(self) -> bool:
        """检查是否存在异常区间"""
        return len(self._anomalous_intervals) > 0
    
    def get_interval_metrics(self, label: str) -> ErrorMetrics:
        """获取指定温度区间的误差指标"""
        if label not in self._interval_errors:
            raise ValueError(f"温度区间 '{label}' 未计算误差指标")
        return self._interval_errors[label]
    
    def get_all_metrics(self) -> Dict[str, ErrorMetrics]:
        """获取所有温度区间的误差指标"""
        return dict(self._interval_errors)
    
    def get_residuals(self, label: str) -> np.ndarray:
        """获取指定温度区间的残差数组"""
        if label not in self._residuals:
            raise ValueError(f"温度区间 '{label}' 未计算残差")
        return self._residuals[label]
    
    def get_all_residuals(self) -> Dict[str, np.ndarray]:
        """获取所有温度区间的残差数组"""
        return dict(self._residuals)
    
    def generate_summary_report(self) -> str:
        """
        生成汇总误差报告
        
        返回:
            格式化的报告字符串
        """
        lines = ["=" * 60]
        lines.append("电池衰减拟合误差汇总报告")
        lines.append("=" * 60)
        lines.append("")
        
        # 显示正常区间的误差数据
        if self._interval_errors:
            lines.append("【正常拟合区间】")
            lines.append("-" * 60)
            header = f"{'温度区间':<15} {'RMSE':<10} {'MAE':<10} {'MAPE(%)':<10} {'R²':<10}"
            lines.append(header)
            lines.append("-" * 60)
            
            for label, metrics in self._interval_errors.items():
                line = (f"{label:<15} "
                       f"{metrics.rmse:<10.6f} "
                       f"{metrics.mae:<10.6f} "
                       f"{metrics.mape:<10.4f} "
                       f"{metrics.r2:<10.6f}")
                lines.append(line)
        else:
            lines.append("【正常拟合区间】")
            lines.append("-" * 60)
            lines.append("(无)")
        
        lines.append("")
        
        # 显示异常区间
        if self._anomalous_intervals:
            lines.append("=" * 60)
            lines.append("【异常区间警告】")
            lines.append("-" * 60)
            
            # 按状态分组显示
            invalid_data = {k: v for k, v in self._anomalous_intervals.items() 
                           if v.status == IntervalStatus.INVALID_DATA}
            failed = {k: v for k, v in self._anomalous_intervals.items() 
                     if v.status == IntervalStatus.FAILED}
            
            if invalid_data:
                lines.append("")
                lines.append("> 数据无效的区间:")
                for label, info in invalid_data.items():
                    lines.append(f"  - [{label}]: {info.error_message}")
            
            if failed:
                lines.append("")
                lines.append("> 拟合失败的区间:")
                for label, info in failed.items():
                    lines.append(f"  - [{label}]: {info.error_message}")
            
            lines.append("")
            lines.append("=" * 60)
            lines.append(f"警告: 共有 {len(self._anomalous_intervals)} 个区间存在异常，请检查数据！")
        else:
            lines.append("=" * 60)
            lines.append("所有区间拟合正常，无异常区间。")
        
        lines.append("")
        lines.append("=" * 60)
        lines.append("详细指标说明:")
        lines.append("-" * 60)
        lines.append("RMSE (均方根误差): 衡量预测值与实际值的偏差")
        lines.append("MAE (平均绝对误差): 平均绝对偏差")
        lines.append("MAPE (平均绝对百分比误差): 相对误差百分比")
        lines.append("R² (决定系数): 拟合优度，越接近1越好")
        lines.append("NRMSE (归一化RMSE): 归一化后的均方根误差")
        lines.append("=" * 60)
        
        return "\n".join(lines)
    
    def generate_detailed_report(self, label: str) -> str:
        """
        生成指定温度区间的详细误差报告
        
        参数:
            label: 温度区间标签
        
        返回:
            格式化的详细报告字符串
        """
        if label not in self._interval_errors:
            raise ValueError(f"温度区间 '{label}' 未计算误差指标")
        
        metrics = self._interval_errors[label]
        
        lines = ["=" * 60]
        lines.append(f"温度区间 '{label}' 详细误差报告")
        lines.append("=" * 60)
        lines.append("")
        
        lines.append("【基本误差指标】")
        lines.append("-" * 60)
        lines.append(f"RMSE (均方根误差):       {metrics.rmse:.8f}")
        lines.append(f"MAE (平均绝对误差):       {metrics.mae:.8f}")
        lines.append(f"MAPE (平均百分比误差):    {metrics.mape:.4f}%")
        lines.append(f"R² (决定系数):            {metrics.r2:.8f}")
        lines.append(f"NRMSE (归一化RMSE):       {metrics.nrmse:.8f}")
        
        lines.append("")
        lines.append("【残差统计】")
        lines.append("-" * 60)
        lines.append(f"最大误差:         {metrics.max_error:.8f}")
        lines.append(f"最小误差:         {metrics.min_error:.8f}")
        lines.append(f"平均误差:         {metrics.mean_error:.8f}")
        lines.append(f"误差标准差:       {metrics.std_error:.8f}")
        
        lines.append("")
        lines.append("=" * 60)
        
        return "\n".join(lines)
    
    def export_summary_to_dict(self) -> Dict:
        """
        将汇总报告导出为字典格式
        
        返回:
            包含所有误差指标的字典
        """
        result = {
            'normal_intervals': {},
            'anomalous_intervals': {}
        }
        
        for label, metrics in self._interval_errors.items():
            result['normal_intervals'][label] = {
                'rmse': metrics.rmse,
                'mae': metrics.mae,
                'mape': metrics.mape,
                'r2': metrics.r2,
                'nrmse': metrics.nrmse,
                'max_error': metrics.max_error,
                'min_error': metrics.min_error,
                'mean_error': metrics.mean_error,
                'std_error': metrics.std_error
            }
        
        for label, info in self._anomalous_intervals.items():
            result['anomalous_intervals'][label] = {
                'status': info.status.value,
                'error_message': info.error_message
            }
        
        return result
