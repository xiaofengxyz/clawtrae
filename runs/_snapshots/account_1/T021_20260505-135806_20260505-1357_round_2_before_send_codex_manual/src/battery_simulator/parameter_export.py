"""
参数导出模块
支持将拟合参数和误差数据导出到多种格式
"""

import json
import csv
from typing import Dict, List, Tuple, Optional, Any
from pathlib import Path
from .core import TemperatureFitter, DegradationModel
from .error_report import ErrorReport, ErrorMetrics


class ParameterExporter:
    """参数导出类"""
    
    def __init__(self, fitter: Optional[TemperatureFitter] = None,
                 error_report: Optional[ErrorReport] = None):
        """
        初始化参数导出器
        
        参数:
            fitter: 温度区间拟合器实例（可选）
            error_report: 误差报告实例（可选）
        """
        self._fitter = fitter
        self._error_report = error_report
    
    def set_fitter(self, fitter: TemperatureFitter) -> None:
        """设置温度区间拟合器"""
        self._fitter = fitter
    
    def set_error_report(self, error_report: ErrorReport) -> None:
        """设置误差报告实例"""
        self._error_report = error_report
    
    def _collect_model_info(self) -> Dict[str, Any]:
        """
        收集模型信息
        
        返回:
            包含模型信息的字典
        """
        info = {}
        
        if self._fitter is not None:
            info['model_type'] = self._fitter.model_type
            info['intervals'] = []
            
            for label in self._fitter.list_intervals():
                interval = self._fitter.get_temperature_interval(label)
                interval_info = {
                    'label': label,
                    'min_temperature': float(interval.min_temp),
                    'max_temperature': float(interval.max_temp),
                    'data_points': len(interval.cycles),
                    'cycles': interval.cycles.tolist(),
                    'capacities': interval.capacities.tolist()
                }
                
                # 添加拟合参数（如果已拟合）
                try:
                    params = self._fitter.get_interval_params(label)
                    interval_info['fitted_parameters'] = [float(p) for p in params]
                    
                    # 添加模型表达式
                    if self._fitter.model_type == 'exponential':
                        interval_info['model_expression'] = (
                            f"capacity = {params[0]:.6f} * exp(-{params[1]:.6f} * cycles) + {params[2]:.6f}"
                        )
                    elif self._fitter.model_type == 'power_law':
                        interval_info['model_expression'] = (
                            f"capacity = {params[0]:.6f} * (cycles + 1)^(-{params[1]:.6f}) + {params[2]:.6f}"
                        )
                    elif self._fitter.model_type == 'double_exponential':
                        interval_info['model_expression'] = (
                            f"capacity = {params[0]:.6f} * exp(-{params[1]:.6f} * cycles) + "
                            f"{params[2]:.6f} * exp(-{params[3]:.6f} * cycles) + {params[4]:.6f}"
                        )
                except (ValueError, RuntimeError):
                    interval_info['fitted_parameters'] = None
                    interval_info['model_expression'] = "Not fitted"
                
                info['intervals'].append(interval_info)
        
        return info
    
    def _collect_error_metrics(self) -> Dict[str, Any]:
        """
        收集误差指标
        
        返回:
            包含误差指标的字典
        """
        metrics_dict = {}
        
        if self._error_report is not None:
            try:
                all_metrics = self._error_report.get_all_metrics()
                for label, metrics in all_metrics.items():
                    metrics_dict[label] = {
                        'rmse': float(metrics.rmse),
                        'mae': float(metrics.mae),
                        'mape_percent': float(metrics.mape),
                        'r2': float(metrics.r2),
                        'nrmse': float(metrics.nrmse),
                        'max_error': float(metrics.max_error),
                        'min_error': float(metrics.min_error),
                        'mean_error': float(metrics.mean_error),
                        'std_error': float(metrics.std_error)
                    }
            except Exception:
                pass
        
        return metrics_dict
    
    def export_to_dict(self) -> Dict[str, Any]:
        """
        导出所有数据为字典格式
        
        返回:
            包含所有数据的字典
        """
        result = {
            'version': '1.0',
            'model_info': self._collect_model_info(),
            'error_metrics': self._collect_error_metrics()
        }
        return result
    
    def export_to_json(self, file_path: str, indent: int = 2) -> None:
        """
        导出数据为 JSON 文件
        
        参数:
            file_path: 输出文件路径
            indent: 缩进空格数
        """
        data = self.export_to_dict()
        file_path = Path(file_path)
        
        # 确保目录存在
        file_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=indent, ensure_ascii=False)
    
    def export_params_to_csv(self, file_path: str) -> None:
        """
        导出拟合参数为 CSV 文件
        
        参数:
            file_path: 输出文件路径
        """
        if self._fitter is None:
            raise RuntimeError("未设置温度区间拟合器")
        
        file_path = Path(file_path)
        file_path.parent.mkdir(parents=True, exist_ok=True)
        
        intervals = self._fitter.list_intervals()
        
        # 准备数据
        rows = []
        
        # 表头
        headers = ['温度区间', '最低温度', '最高温度', '数据点数']
        
        # 根据模型类型添加参数列
        model_type = self._fitter.model_type
        if model_type == 'exponential':
            headers.extend(['参数_a', '参数_b', '参数_c', '模型表达式'])
        elif model_type == 'power_law':
            headers.extend(['参数_a', '参数_b', '参数_c', '模型表达式'])
        elif model_type == 'double_exponential':
            headers.extend(['参数_a1', '参数_b1', '参数_a2', '参数_b2', '参数_c', '模型表达式'])
        
        rows.append(headers)
        
        # 数据行
        for label in intervals:
            interval = self._fitter.get_temperature_interval(label)
            row = [
                label,
                interval.min_temp,
                interval.max_temp,
                len(interval.cycles)
            ]
            
            try:
                params = self._fitter.get_interval_params(label)
                row.extend([float(p) for p in params])
                
                # 模型表达式
                if model_type == 'exponential':
                    expr = f"{params[0]:.6f} * exp(-{params[1]:.6f} * cycles) + {params[2]:.6f}"
                elif model_type == 'power_law':
                    expr = f"{params[0]:.6f} * (cycles + 1)^(-{params[1]:.6f}) + {params[2]:.6f}"
                elif model_type == 'double_exponential':
                    expr = (f"{params[0]:.6f} * exp(-{params[1]:.6f} * cycles) + "
                           f"{params[2]:.6f} * exp(-{params[3]:.6f} * cycles) + {params[4]:.6f}")
                row.append(expr)
            except (ValueError, RuntimeError):
                # 未拟合的情况
                if model_type in ['exponential', 'power_law']:
                    row.extend([None, None, None, "未拟合"])
                elif model_type == 'double_exponential':
                    row.extend([None, None, None, None, None, "未拟合"])
            
            rows.append(row)
        
        # 写入 CSV
        with open(file_path, 'w', newline='', encoding='utf-8-sig') as f:
            writer = csv.writer(f)
            writer.writerows(rows)
    
    def export_errors_to_csv(self, file_path: str) -> None:
        """
        导出误差指标为 CSV 文件
        
        参数:
            file_path: 输出文件路径
        """
        if self._error_report is None:
            raise RuntimeError("未设置误差报告实例")
        
        file_path = Path(file_path)
        file_path.parent.mkdir(parents=True, exist_ok=True)
        
        try:
            all_metrics = self._error_report.get_all_metrics()
        except Exception as e:
            raise RuntimeError(f"获取误差指标失败: {e}")
        
        # 表头
        headers = [
            '温度区间',
            'RMSE',
            'MAE',
            'MAPE(%)',
            'R²',
            'NRMSE',
            '最大误差',
            '最小误差',
            '平均误差',
            '误差标准差'
        ]
        
        rows = [headers]
        
        # 数据行
        for label, metrics in all_metrics.items():
            row = [
                label,
                f"{metrics.rmse:.8f}",
                f"{metrics.mae:.8f}",
                f"{metrics.mape:.4f}",
                f"{metrics.r2:.8f}",
                f"{metrics.nrmse:.8f}",
                f"{metrics.max_error:.8f}",
                f"{metrics.min_error:.8f}",
                f"{metrics.mean_error:.8f}",
                f"{metrics.std_error:.8f}"
            ]
            rows.append(row)
        
        # 写入 CSV
        with open(file_path, 'w', newline='', encoding='utf-8-sig') as f:
            writer = csv.writer(f)
            writer.writerows(rows)
    
    def export_all_to_csv(self, params_file: str, errors_file: str) -> None:
        """
        导出所有数据为多个 CSV 文件
        
        参数:
            params_file: 参数文件路径
            errors_file: 误差文件路径
        """
        self.export_params_to_csv(params_file)
        self.export_errors_to_csv(errors_file)
    
    def generate_parameter_text_report(self) -> str:
        """
        生成参数文本报告
        
        返回:
            格式化的参数报告字符串
        """
        if self._fitter is None:
            return "未设置温度区间拟合器"
        
        lines = ["=" * 60]
        lines.append("电池衰减模型参数报告")
        lines.append("=" * 60)
        lines.append(f"模型类型: {self._fitter.model_type}")
        lines.append("")
        
        intervals = self._fitter.list_intervals()
        
        for label in intervals:
            interval = self._fitter.get_temperature_interval(label)
            
            lines.append("-" * 60)
            lines.append(f"【温度区间】{label}")
            lines.append("-" * 60)
            lines.append(f"温度范围: {interval.min_temp}°C ~ {interval.max_temp}°C")
            lines.append(f"数据点数: {len(interval.cycles)}")
            
            try:
                params = self._fitter.get_interval_params(label)
                lines.append("")
                lines.append("拟合参数:")
                
                if self._fitter.model_type == 'exponential':
                    lines.append(f"  a = {params[0]:.8f} (衰减幅度)")
                    lines.append(f"  b = {params[1]:.8f} (衰减速率)")
                    lines.append(f"  c = {params[2]:.8f} (剩余容量下限)")
                    lines.append("")
                    lines.append("模型表达式:")
                    lines.append(f"  capacity = {params[0]:.6f} * exp(-{params[1]:.6f} * cycles) + {params[2]:.6f}")
                
                elif self._fitter.model_type == 'power_law':
                    lines.append(f"  a = {params[0]:.8f} (衰减幅度)")
                    lines.append(f"  b = {params[1]:.8f} (衰减指数)")
                    lines.append(f"  c = {params[2]:.8f} (剩余容量下限)")
                    lines.append("")
                    lines.append("模型表达式:")
                    lines.append(f"  capacity = {params[0]:.6f} * (cycles + 1)^(-{params[1]:.6f}) + {params[2]:.6f}")
                
                elif self._fitter.model_type == 'double_exponential':
                    lines.append(f"  a1 = {params[0]:.8f} (第一阶段衰减幅度)")
                    lines.append(f"  b1 = {params[1]:.8f} (第一阶段衰减速率)")
                    lines.append(f"  a2 = {params[2]:.8f} (第二阶段衰减幅度)")
                    lines.append(f"  b2 = {params[3]:.8f} (第二阶段衰减速率)")
                    lines.append(f"  c  = {params[4]:.8f} (剩余容量下限)")
                    lines.append("")
                    lines.append("模型表达式:")
                    lines.append(f"  capacity = {params[0]:.6f} * exp(-{params[1]:.6f} * cycles)")
                    lines.append(f"           + {params[2]:.6f} * exp(-{params[3]:.6f} * cycles)")
                    lines.append(f"           + {params[4]:.6f}")
            
            except (ValueError, RuntimeError):
                lines.append("")
                lines.append("状态: 未拟合")
            
            lines.append("")
        
        lines.append("=" * 60)
        
        return "\n".join(lines)
