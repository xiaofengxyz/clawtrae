"""
电池衰减仿真工具
用于按温度区间拟合衰减曲线、生成误差报告和导出参数
"""

from .core import DegradationModel, TemperatureFitter, IntervalStatus, TemperatureInterval
from .error_report import ErrorReport
from .parameter_export import ParameterExporter
from .exceptions import (
    BatterySimulatorError,
    DataValidationError,
    ModelFittingError,
    IntervalError,
    ExportError,
    ParameterError
)

__version__ = "0.1.0"
__all__ = [
    "DegradationModel", 
    "TemperatureFitter", 
    "IntervalStatus",
    "TemperatureInterval",
    "ErrorReport", 
    "ParameterExporter",
    "BatterySimulatorError",
    "DataValidationError",
    "ModelFittingError",
    "IntervalError",
    "ExportError",
    "ParameterError"
]
