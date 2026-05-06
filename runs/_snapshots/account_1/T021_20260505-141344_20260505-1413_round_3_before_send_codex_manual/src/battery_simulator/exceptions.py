"""
电池衰减仿真工具异常模块
定义项目特定的异常类型
"""


class BatterySimulatorError(Exception):
    """电池衰减仿真工具基础异常类"""
    pass


class DataValidationError(BatterySimulatorError):
    """数据验证错误"""
    pass


class ModelFittingError(BatterySimulatorError):
    """模型拟合错误"""
    pass


class IntervalError(BatterySimulatorError):
    """温度区间相关错误"""
    pass


class ExportError(BatterySimulatorError):
    """导出错误"""
    pass


class ParameterError(BatterySimulatorError):
    """参数相关错误"""
    pass
