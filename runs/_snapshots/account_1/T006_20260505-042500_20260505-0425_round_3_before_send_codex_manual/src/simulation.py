import numpy as np
from typing import Dict, List, Tuple, Optional, Any
from dataclasses import dataclass
from enum import Enum


class DataPointStatus(Enum):
    VALID = "valid"
    MISSING = "missing"
    OUTLIER = "outlier"


@dataclass
class DataPoint:
    index: int
    x: float
    y: float
    status: DataPointStatus
    raw_value: Any


@dataclass
class FitResult:
    success: bool
    coefficients: Optional[np.ndarray]
    degree: int
    r_squared: Optional[float]
    valid_points_count: int
    total_points_count: int
    message: str


@dataclass
class ErrorReport:
    overall_rmse: float
    overall_mae: float
    r_squared: float
    anomaly_intervals: List[Dict[str, Any]]
    point_errors: List[Dict[str, Any]]
    summary: str


def preprocess_temperature_data(
    cycles: List[float],
    temperatures: List[Any],
    outlier_threshold: float = 3.0
) -> Tuple[List[DataPoint], List[DataPoint]]:
    if len(cycles) != len(temperatures):
        raise ValueError("cycles and temperatures must have the same length")
    
    all_points: List[DataPoint] = []
    valid_points: List[DataPoint] = []
    
    for i, (x, y) in enumerate(zip(cycles, temperatures)):
        point = DataPoint(
            index=i,
            x=float(x),
            y=0.0,
            status=DataPointStatus.VALID,
            raw_value=y
        )
        
        if y is None:
            point.status = DataPointStatus.MISSING
        elif isinstance(y, float) and np.isnan(y):
            point.status = DataPointStatus.MISSING
        elif not isinstance(y, (int, float)):
            point.status = DataPointStatus.MISSING
        else:
            point.y = float(y)
        
        all_points.append(point)
        if point.status == DataPointStatus.VALID:
            valid_points.append(point)
    
    if len(valid_points) >= 3:
        valid_values = np.array([p.y for p in valid_points])
        mean = np.mean(valid_values)
        std = np.std(valid_values)
        
        if std > 0:
            for point in valid_points:
                z_score = abs(point.y - mean) / std
                if z_score > outlier_threshold:
                    point.status = DataPointStatus.OUTLIER
                    for p in all_points:
                        if p.index == point.index:
                            p.status = DataPointStatus.OUTLIER
            
            valid_points = [p for p in valid_points if p.status == DataPointStatus.VALID]
    
    return all_points, valid_points


def fit_temperature_curve(
    cycles: List[float],
    temperatures: List[Any],
    degree: int = 2,
    outlier_threshold: float = 3.0
) -> Tuple[FitResult, List[DataPoint]]:
    if degree < 1:
        return FitResult(
            success=False,
            coefficients=None,
            degree=degree,
            r_squared=None,
            valid_points_count=0,
            total_points_count=len(cycles),
            message="Degree must be at least 1"
        ), []
    
    all_points, valid_points = preprocess_temperature_data(
        cycles, temperatures, outlier_threshold
    )
    
    min_points_required = degree + 1
    if len(valid_points) < min_points_required:
        return FitResult(
            success=False,
            coefficients=None,
            degree=degree,
            r_squared=None,
            valid_points_count=len(valid_points),
            total_points_count=len(all_points),
            message=f"Insufficient valid points: need {min_points_required}, have {len(valid_points)}"
        ), all_points
    
    x = np.array([p.x for p in valid_points])
    y = np.array([p.y for p in valid_points])
    
    try:
        coefficients, residuals, _, _, _ = np.polyfit(x, y, degree, full=True)
        
        y_pred = np.polyval(coefficients, x)
        ss_total = np.sum((y - np.mean(y)) ** 2)
        r_squared = 1 - (np.sum((y - y_pred) ** 2) / ss_total) if ss_total > 0 else 0.0
        
        return FitResult(
            success=True,
            coefficients=coefficients,
            degree=degree,
            r_squared=r_squared,
            valid_points_count=len(valid_points),
            total_points_count=len(all_points),
            message=f"Fit successful with R²={r_squared:.4f}"
        ), all_points
        
    except Exception as e:
        return FitResult(
            success=False,
            coefficients=None,
            degree=degree,
            r_squared=None,
            valid_points_count=len(valid_points),
            total_points_count=len(all_points),
            message=f"Fit failed: {str(e)}"
        ), all_points


def generate_error_report(
    all_points: List[DataPoint],
    fit_result: FitResult
) -> ErrorReport:
    if not fit_result.success or fit_result.coefficients is None:
        anomaly_intervals = _find_anomaly_intervals(all_points)
        return ErrorReport(
            overall_rmse=float('nan'),
            overall_mae=float('nan'),
            r_squared=float('nan'),
            anomaly_intervals=anomaly_intervals,
            point_errors=[],
            summary=f"Cannot generate error report: {fit_result.message}"
        )
    
    valid_points = [p for p in all_points if p.status == DataPointStatus.VALID]
    
    if len(valid_points) == 0:
        anomaly_intervals = _find_anomaly_intervals(all_points)
        return ErrorReport(
            overall_rmse=float('nan'),
            overall_mae=float('nan'),
            r_squared=float('nan'),
            anomaly_intervals=anomaly_intervals,
            point_errors=[],
            summary="No valid points for error calculation"
        )
    
    x_valid = np.array([p.x for p in valid_points])
    y_valid = np.array([p.y for p in valid_points])
    y_pred = np.polyval(fit_result.coefficients, x_valid)
    
    residuals = y_valid - y_pred
    mse = np.mean(residuals ** 2)
    rmse = np.sqrt(mse)
    mae = np.mean(np.abs(residuals))
    
    point_errors: List[Dict[str, Any]] = []
    for i, point in enumerate(all_points):
        error_info = {
            "index": point.index,
            "x": point.x,
            "status": point.status.value,
            "raw_value": point.raw_value
        }
        
        if point.status == DataPointStatus.VALID:
            pred = np.polyval(fit_result.coefficients, np.array([point.x]))[0]
            residual = point.y - pred
            error_info.update({
                "actual": point.y,
                "predicted": float(pred),
                "residual": float(residual),
                "absolute_error": float(abs(residual))
            })
        
        point_errors.append(error_info)
    
    anomaly_intervals = _find_anomaly_intervals(all_points)
    
    anomaly_count = sum(1 for p in all_points if p.status != DataPointStatus.VALID)
    summary = (
        f"Error Report: RMSE={rmse:.4f}, MAE={mae:.4f}, "
        f"R²={fit_result.r_squared:.4f}, "
        f"Valid points: {len(valid_points)}/{len(all_points)}, "
        f"Anomalies: {anomaly_count}"
    )
    
    return ErrorReport(
        overall_rmse=float(rmse),
        overall_mae=float(mae),
        r_squared=float(fit_result.r_squared) if fit_result.r_squared is not None else float('nan'),
        anomaly_intervals=anomaly_intervals,
        point_errors=point_errors,
        summary=summary
    )


def _find_anomaly_intervals(all_points: List[DataPoint]) -> List[Dict[str, Any]]:
    intervals: List[Dict[str, Any]] = []
    
    if not all_points:
        return intervals
    
    current_interval: Optional[Dict[str, Any]] = None
    
    for point in all_points:
        if point.status != DataPointStatus.VALID:
            if current_interval is None:
                current_interval = {
                    "start_index": point.index,
                    "start_x": point.x,
                    "end_index": point.index,
                    "end_x": point.x,
                    "type": point.status.value,
                    "count": 1,
                    "points": [{"index": point.index, "x": point.x, "raw_value": point.raw_value}]
                }
            else:
                if current_interval["type"] == point.status.value:
                    current_interval["end_index"] = point.index
                    current_interval["end_x"] = point.x
                    current_interval["count"] += 1
                    current_interval["points"].append({
                        "index": point.index, "x": point.x, "raw_value": point.raw_value
                    })
                else:
                    intervals.append(current_interval)
                    current_interval = {
                        "start_index": point.index,
                        "start_x": point.x,
                        "end_index": point.index,
                        "end_x": point.x,
                        "type": point.status.value,
                        "count": 1,
                        "points": [{"index": point.index, "x": point.x, "raw_value": point.raw_value}]
                    }
        else:
            if current_interval is not None:
                intervals.append(current_interval)
                current_interval = None
    
    if current_interval is not None:
        intervals.append(current_interval)
    
    return intervals


def moving_average(values, window=3):
    arr = np.asarray(values, dtype=float)
    if len(arr) < window:
        return arr
    return np.convolve(arr, np.ones(window) / window, mode="valid")
