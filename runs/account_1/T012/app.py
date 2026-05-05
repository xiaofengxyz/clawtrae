import pandas as pd
import json
import os
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field
from enum import Enum
import threading


# ==================== 错误处理模块 ====================
class ErrorCode(Enum):
    SUCCESS = 0
    NOT_FOUND = 1
    ALREADY_EXISTS = 2
    INVALID_INPUT = 3
    INTERNAL_ERROR = 4
    OFFLINE = 5
    THRESHOLD_ERROR = 6
    FILTER_ERROR = 7


@dataclass
class Result:
    success: bool
    error_code: ErrorCode = ErrorCode.SUCCESS
    error_message: str = ""
    data: Any = None

    @classmethod
    def ok(cls, data: Any = None) -> "Result":
        return cls(success=True, data=data)

    @classmethod
    def fail(cls, error_code: ErrorCode, error_message: str) -> "Result":
        return cls(success=False, error_code=error_code, error_message=error_message)


# ==================== 核心模型 ====================
class DeviceStatus(Enum):
    ONLINE = "online"
    OFFLINE = "offline"
    WARNING = "warning"


@dataclass
class Device:
    id: str
    name: str
    status: DeviceStatus = DeviceStatus.ONLINE
    last_online: datetime = field(default_factory=datetime.now)
    created_at: datetime = field(default_factory=datetime.now)
    metadata: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "status": self.status.value,
            "last_online": self.last_online.isoformat(),
            "created_at": self.created_at.isoformat(),
            "metadata": self.metadata
        }


@dataclass
class Metric:
    id: str
    name: str
    device_id: str
    unit: str
    created_at: datetime = field(default_factory=datetime.now)
    metadata: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "device_id": self.device_id,
            "unit": self.unit,
            "created_at": self.created_at.isoformat(),
            "metadata": self.metadata
        }


class AlertRuleType(Enum):
    GREATER_THAN = "gt"
    LESS_THAN = "lt"
    GREATER_OR_EQUAL = "gte"
    LESS_OR_EQUAL = "lte"
    EQUALS = "eq"
    NOT_EQUALS = "ne"


@dataclass
class AlertRule:
    id: str
    name: str
    metric_id: str
    rule_type: AlertRuleType
    threshold: float
    enabled: bool = True
    last_triggered: Optional[datetime] = None
    created_at: datetime = field(default_factory=datetime.now)
    metadata: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "metric_id": self.metric_id,
            "rule_type": self.rule_type.value,
            "threshold": self.threshold,
            "enabled": self.enabled,
            "last_triggered": self.last_triggered.isoformat() if self.last_triggered else None,
            "created_at": self.created_at.isoformat(),
            "metadata": self.metadata
        }


@dataclass
class MetricData:
    metric_id: str
    value: float
    timestamp: datetime = field(default_factory=datetime.now)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "metric_id": self.metric_id,
            "value": self.value,
            "timestamp": self.timestamp.isoformat()
        }


# ==================== 存储基类 ====================
class BaseStore:
    def __init__(self):
        self._items: Dict[str, Any] = {}
        self._lock = threading.Lock()

    def _get_by_id(self, item_id: str) -> Optional[Any]:
        return self._items.get(item_id)

    def _list_all(self) -> List[Any]:
        return list(self._items.values())

    def _add(self, item: Any, item_id: str) -> Result:
        with self._lock:
            if item_id in self._items:
                return Result.fail(
                    ErrorCode.ALREADY_EXISTS,
                    f"{type(item).__name__} with id {item_id} already exists"
                )
            self._items[item_id] = item
            return Result.ok(item)

    def _update(self, item_id: str, updates: Dict[str, Any]) -> Result:
        with self._lock:
            item = self._items.get(item_id)
            if not item:
                return Result.fail(
                    ErrorCode.NOT_FOUND,
                    f"Item with id {item_id} not found"
                )
            
            for key, value in updates.items():
                if hasattr(item, key):
                    setattr(item, key, value)
            
            return Result.ok(item)

    def _delete(self, item_id: str) -> Result:
        with self._lock:
            if item_id not in self._items:
                return Result.fail(
                    ErrorCode.NOT_FOUND,
                    f"Item with id {item_id} not found"
                )
            del self._items[item_id]
            return Result.ok()


# ==================== 设备存储 ====================
class DeviceStore(BaseStore):
    def add(self, device: Device) -> Result:
        return self._add(device, device.id)

    def get(self, device_id: str) -> Optional[Device]:
        return self._get_by_id(device_id)

    def list(self) -> List[Device]:
        return self._list_all()

    def update(self, device_id: str, updates: Dict[str, Any]) -> Result:
        return self._update(device_id, updates)

    def delete(self, device_id: str) -> Result:
        return self._delete(device_id)


# ==================== 指标存储 ====================
class MetricStore(BaseStore):
    def add(self, metric: Metric) -> Result:
        return self._add(metric, metric.id)

    def get(self, metric_id: str) -> Optional[Metric]:
        return self._get_by_id(metric_id)

    def list(self) -> List[Metric]:
        return self._list_all()

    def list_by_device(self, device_id: str) -> List[Metric]:
        return [m for m in self._list_all() if m.device_id == device_id]

    def update(self, metric_id: str, updates: Dict[str, Any]) -> Result:
        return self._update(metric_id, updates)

    def delete(self, metric_id: str) -> Result:
        return self._delete(metric_id)


# ==================== 告警规则存储 ====================
class AlertRuleStore(BaseStore):
    def add(self, rule: AlertRule) -> Result:
        return self._add(rule, rule.id)

    def get(self, rule_id: str) -> Optional[AlertRule]:
        return self._get_by_id(rule_id)

    def list(self) -> List[AlertRule]:
        return self._list_all()

    def list_by_metric(self, metric_id: str) -> List[AlertRule]:
        return [r for r in self._list_all() if r.metric_id == metric_id]

    def update(self, rule_id: str, updates: Dict[str, Any]) -> Result:
        return self._update(rule_id, updates)

    def delete(self, rule_id: str) -> Result:
        return self._delete(rule_id)


# ==================== 指标数据存储 ====================
class MetricDataStore:
    def __init__(self):
        self._data: Dict[str, List[MetricData]] = {}
        self._lock = threading.Lock()

    def add(self, data: MetricData) -> Result:
        with self._lock:
            if data.metric_id not in self._data:
                self._data[data.metric_id] = []
            self._data[data.metric_id].append(data)
            self._data[data.metric_id].sort(key=lambda x: x.timestamp)
            return Result.ok(data)

    def get_by_metric(self, metric_id: str, start_time: Optional[datetime] = None, 
                      end_time: Optional[datetime] = None) -> List[MetricData]:
        with self._lock:
            if metric_id not in self._data:
                return []
            
            data = self._data[metric_id]
            
            if start_time:
                data = [d for d in data if d.timestamp >= start_time]
            if end_time:
                data = [d for d in data if d.timestamp <= end_time]
            
            return data

    def get_latest(self, metric_id: str) -> Optional[MetricData]:
        with self._lock:
            if metric_id not in self._data or not self._data[metric_id]:
                return None
            return self._data[metric_id][-1]

    def delete_old(self, metric_id: str, before: datetime) -> Result:
        with self._lock:
            if metric_id not in self._data:
                return Result.ok()
            
            original_count = len(self._data[metric_id])
            self._data[metric_id] = [
                d for d in self._data[metric_id] if d.timestamp >= before
            ]
            deleted_count = original_count - len(self._data[metric_id])
            
            return Result.ok({"deleted_count": deleted_count})


# ==================== 离线断点管理 ====================
class OfflineBreakpointManager:
    def __init__(self, data_store: MetricDataStore, device_store: DeviceStore,
                 persistence_path: Optional[str] = None):
        self._data_store = data_store
        self._device_store = device_store
        self._persistence_path = persistence_path
        self._breakpoints: Dict[str, datetime] = {}
        self._lock = threading.Lock()
        
        if persistence_path and os.path.exists(persistence_path):
            self._load_breakpoints()

    def record_breakpoint(self, device_id: str) -> Result:
        device = self._device_store.get(device_id)
        if not device:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Device {device_id} not found"
            )
        
        with self._lock:
            self._breakpoints[device_id] = datetime.now()
            self._device_store.update(device_id, {"status": DeviceStatus.OFFLINE})
            
            if self._persistence_path:
                self._save_breakpoints()
            
            return Result.ok({"breakpoint_time": self._breakpoints[device_id]})

    def restore_breakpoint(self, device_id: str) -> Result:
        device = self._device_store.get(device_id)
        if not device:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Device {device_id} not found"
            )
        
        with self._lock:
            if device_id not in self._breakpoints:
                return Result.fail(
                    ErrorCode.NOT_FOUND,
                    f"No breakpoint found for device {device_id}"
                )
            
            breakpoint_time = self._breakpoints[device_id]
            self._device_store.update(device_id, {
                "status": DeviceStatus.ONLINE,
                "last_online": datetime.now()
            })
            
            del self._breakpoints[device_id]
            
            if self._persistence_path:
                self._save_breakpoints()
            
            return Result.ok({
                "breakpoint_time": breakpoint_time,
                "offline_duration": (datetime.now() - breakpoint_time).total_seconds()
            })

    def get_breakpoint(self, device_id: str) -> Optional[datetime]:
        with self._lock:
            return self._breakpoints.get(device_id)

    def list_offline_devices(self) -> List[Dict[str, Any]]:
        with self._lock:
            result = []
            for device_id, breakpoint_time in self._breakpoints.items():
                device = self._device_store.get(device_id)
                if device:
                    result.append({
                        "device_id": device_id,
                        "device_name": device.name,
                        "breakpoint_time": breakpoint_time,
                        "offline_duration": (datetime.now() - breakpoint_time).total_seconds()
                    })
            return result

    def _save_breakpoints(self):
        if not self._persistence_path:
            return
        
        data = {
            device_id: bp.isoformat()
            for device_id, bp in self._breakpoints.items()
        }
        
        with open(self._persistence_path, 'w') as f:
            json.dump(data, f)

    def _load_breakpoints(self):
        if not self._persistence_path or not os.path.exists(self._persistence_path):
            return
        
        with open(self._persistence_path, 'r') as f:
            data = json.load(f)
        
        self._breakpoints = {
            device_id: datetime.fromisoformat(bp_str)
            for device_id, bp_str in data.items()
        }


# ==================== 阈值刷新管理 ====================
class ThresholdRefreshManager:
    def __init__(self, rule_store: AlertRuleStore, metric_store: MetricStore,
                 data_store: MetricDataStore):
        self._rule_store = rule_store
        self._metric_store = metric_store
        self._data_store = data_store
        self._last_refresh: Dict[str, datetime] = {}
        self._lock = threading.Lock()

    def refresh_threshold(self, rule_id: str) -> Result:
        rule = self._rule_store.get(rule_id)
        if not rule:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Alert rule {rule_id} not found"
            )
        
        if not rule.enabled:
            return Result.fail(
                ErrorCode.THRESHOLD_ERROR,
                f"Alert rule {rule_id} is disabled"
            )
        
        metric = self._metric_store.get(rule.metric_id)
        if not metric:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Metric {rule.metric_id} not found"
            )
        
        latest_data = self._data_store.get_latest(rule.metric_id)
        if not latest_data:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"No data found for metric {rule.metric_id}"
            )
        
        is_triggered = self._check_threshold(latest_data.value, rule.rule_type, rule.threshold)
        
        with self._lock:
            self._last_refresh[rule_id] = datetime.now()
            if is_triggered:
                rule.last_triggered = datetime.now()
        
        return Result.ok({
            "rule_id": rule_id,
            "metric_id": rule.metric_id,
            "metric_name": metric.name,
            "current_value": latest_data.value,
            "threshold": rule.threshold,
            "rule_type": rule.rule_type.value,
            "is_triggered": is_triggered,
            "last_refresh": self._last_refresh[rule_id]
        })

    def refresh_all_thresholds(self) -> Result:
        rules = self._rule_store.list()
        results = []
        errors = []
        
        for rule in rules:
            if rule.enabled:
                result = self.refresh_threshold(rule.id)
                if result.success:
                    results.append(result.data)
                else:
                    errors.append({
                        "rule_id": rule.id,
                        "error": result.error_message
                    })
        
        return Result.ok({
            "refreshed": len(results),
            "results": results,
            "errors": errors
        })

    def _check_threshold(self, value: float, rule_type: AlertRuleType, threshold: float) -> bool:
        if rule_type == AlertRuleType.GREATER_THAN:
            return value > threshold
        elif rule_type == AlertRuleType.LESS_THAN:
            return value < threshold
        elif rule_type == AlertRuleType.GREATER_OR_EQUAL:
            return value >= threshold
        elif rule_type == AlertRuleType.LESS_OR_EQUAL:
            return value <= threshold
        elif rule_type == AlertRuleType.EQUALS:
            return value == threshold
        elif rule_type == AlertRuleType.NOT_EQUALS:
            return value != threshold
        return False

    def get_last_refresh(self, rule_id: str) -> Optional[datetime]:
        with self._lock:
            return self._last_refresh.get(rule_id)


# ==================== 图表筛选器 ====================
class ChartFilter:
    def __init__(self, metric_store: MetricStore, data_store: MetricDataStore,
                 device_store: DeviceStore):
        self._metric_store = metric_store
        self._data_store = data_store
        self._device_store = device_store

    def filter_metric_data(self, metric_id: str, start_time: Optional[datetime] = None,
                           end_time: Optional[datetime] = None, 
                           value_min: Optional[float] = None,
                           value_max: Optional[float] = None) -> Result:
        metric = self._metric_store.get(metric_id)
        if not metric:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Metric {metric_id} not found"
            )
        
        data = self._data_store.get_by_metric(metric_id, start_time, end_time)
        
        if value_min is not None:
            data = [d for d in data if d.value >= value_min]
        if value_max is not None:
            data = [d for d in data if d.value <= value_max]
        
        return Result.ok({
            "metric_id": metric_id,
            "metric_name": metric.name,
            "unit": metric.unit,
            "count": len(data),
            "data": [d.to_dict() for d in data]
        })

    def filter_by_device(self, device_id: str, metric_ids: Optional[List[str]] = None,
                         start_time: Optional[datetime] = None,
                         end_time: Optional[datetime] = None) -> Result:
        device = self._device_store.get(device_id)
        if not device:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Device {device_id} not found"
            )
        
        device_metrics = self._metric_store.list_by_device(device_id)
        
        if metric_ids:
            device_metrics = [m for m in device_metrics if m.id in metric_ids]
        
        results = []
        for metric in device_metrics:
            data = self._data_store.get_by_metric(metric.id, start_time, end_time)
            results.append({
                "metric_id": metric.id,
                "metric_name": metric.name,
                "unit": metric.unit,
                "count": len(data),
                "data": [d.to_dict() for d in data]
            })
        
        return Result.ok({
            "device_id": device_id,
            "device_name": device.name,
            "metrics_count": len(results),
            "metrics": results
        })

    def aggregate_data(self, metric_id: str, start_time: Optional[datetime] = None,
                       end_time: Optional[datetime] = None, 
                       interval: str = "1h") -> Result:
        metric = self._metric_store.get(metric_id)
        if not metric:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Metric {metric_id} not found"
            )
        
        data = self._data_store.get_by_metric(metric_id, start_time, end_time)
        
        if not data:
            return Result.ok({
                "metric_id": metric_id,
                "metric_name": metric.name,
                "unit": metric.unit,
                "interval": interval,
                "aggregations": []
            })
        
        interval_seconds = self._parse_interval(interval)
        
        if interval_seconds <= 0:
            return Result.fail(
                ErrorCode.FILTER_ERROR,
                f"Invalid interval: {interval}"
            )
        
        first_time = data[0].timestamp
        aggregations = []
        
        current_interval_start = first_time
        current_interval_end = current_interval_start + timedelta(seconds=interval_seconds)
        current_values = []
        
        for d in data:
            while d.timestamp >= current_interval_end:
                if current_values:
                    aggregations.append(self._calculate_aggregation(
                        current_interval_start, current_interval_end, current_values
                    ))
                    current_values = []
                current_interval_start = current_interval_end
                current_interval_end = current_interval_start + timedelta(seconds=interval_seconds)
            
            current_values.append(d.value)
        
        if current_values:
            aggregations.append(self._calculate_aggregation(
                current_interval_start, current_interval_end, current_values
            ))
        
        return Result.ok({
            "metric_id": metric_id,
            "metric_name": metric.name,
            "unit": metric.unit,
            "interval": interval,
            "aggregations": aggregations
        })

    def _parse_interval(self, interval: str) -> int:
        if interval.endswith('s'):
            return int(interval[:-1])
        elif interval.endswith('m'):
            return int(interval[:-1]) * 60
        elif interval.endswith('h'):
            return int(interval[:-1]) * 3600
        elif interval.endswith('d'):
            return int(interval[:-1]) * 86400
        return 3600  # 默认1小时

    def _calculate_aggregation(self, start: datetime, end: datetime, values: List[float]) -> Dict[str, Any]:
        return {
            "start_time": start.isoformat(),
            "end_time": end.isoformat(),
            "count": len(values),
            "min": min(values),
            "max": max(values),
            "avg": sum(values) / len(values),
            "sum": sum(values)
        }


# ==================== 应用服务层 ====================
class IoTMonitoringApp:
    def __init__(self, persistence_path: Optional[str] = None):
        self._device_store = DeviceStore()
        self._metric_store = MetricStore()
        self._rule_store = AlertRuleStore()
        self._data_store = MetricDataStore()
        
        self._breakpoint_manager = OfflineBreakpointManager(
            self._data_store, self._device_store, persistence_path
        )
        self._threshold_manager = ThresholdRefreshManager(
            self._rule_store, self._metric_store, self._data_store
        )
        self._chart_filter = ChartFilter(
            self._metric_store, self._data_store, self._device_store
        )

    # 设备管理
    def create_device(self, device_id: str, name: str, 
                      metadata: Optional[Dict[str, Any]] = None) -> Result:
        if not device_id or not name:
            return Result.fail(
                ErrorCode.INVALID_INPUT,
                "Device ID and name are required"
            )
        
        device = Device(
            id=device_id,
            name=name,
            metadata=metadata or {}
        )
        return self._device_store.add(device)

    def get_device(self, device_id: str) -> Result:
        device = self._device_store.get(device_id)
        if not device:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Device {device_id} not found"
            )
        return Result.ok(device.to_dict())

    def list_devices(self) -> Result:
        devices = self._device_store.list()
        return Result.ok([d.to_dict() for d in devices])

    def update_device(self, device_id: str, updates: Dict[str, Any]) -> Result:
        return self._device_store.update(device_id, updates)

    def delete_device(self, device_id: str) -> Result:
        return self._device_store.delete(device_id)

    # 指标管理
    def create_metric(self, metric_id: str, name: str, device_id: str, 
                      unit: str, metadata: Optional[Dict[str, Any]] = None) -> Result:
        if not metric_id or not name or not device_id or not unit:
            return Result.fail(
                ErrorCode.INVALID_INPUT,
                "Metric ID, name, device ID and unit are required"
            )
        
        device = self._device_store.get(device_id)
        if not device:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Device {device_id} not found"
            )
        
        metric = Metric(
            id=metric_id,
            name=name,
            device_id=device_id,
            unit=unit,
            metadata=metadata or {}
        )
        return self._metric_store.add(metric)

    def get_metric(self, metric_id: str) -> Result:
        metric = self._metric_store.get(metric_id)
        if not metric:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Metric {metric_id} not found"
            )
        return Result.ok(metric.to_dict())

    def list_metrics(self) -> Result:
        metrics = self._metric_store.list()
        return Result.ok([m.to_dict() for m in metrics])

    def list_metrics_by_device(self, device_id: str) -> Result:
        metrics = self._metric_store.list_by_device(device_id)
        return Result.ok([m.to_dict() for m in metrics])

    def update_metric(self, metric_id: str, updates: Dict[str, Any]) -> Result:
        return self._metric_store.update(metric_id, updates)

    def delete_metric(self, metric_id: str) -> Result:
        return self._metric_store.delete(metric_id)

    # 告警规则管理
    def create_alert_rule(self, rule_id: str, name: str, metric_id: str,
                          rule_type: str, threshold: float, 
                          enabled: bool = True, 
                          metadata: Optional[Dict[str, Any]] = None) -> Result:
        if not rule_id or not name or not metric_id or not rule_type:
            return Result.fail(
                ErrorCode.INVALID_INPUT,
                "Rule ID, name, metric ID and rule type are required"
            )
        
        try:
            rule_type_enum = AlertRuleType(rule_type)
        except ValueError:
            return Result.fail(
                ErrorCode.INVALID_INPUT,
                f"Invalid rule type: {rule_type}"
            )
        
        metric = self._metric_store.get(metric_id)
        if not metric:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Metric {metric_id} not found"
            )
        
        rule = AlertRule(
            id=rule_id,
            name=name,
            metric_id=metric_id,
            rule_type=rule_type_enum,
            threshold=threshold,
            enabled=enabled,
            metadata=metadata or {}
        )
        return self._rule_store.add(rule)

    def get_alert_rule(self, rule_id: str) -> Result:
        rule = self._rule_store.get(rule_id)
        if not rule:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Alert rule {rule_id} not found"
            )
        return Result.ok(rule.to_dict())

    def list_alert_rules(self) -> Result:
        rules = self._rule_store.list()
        return Result.ok([r.to_dict() for r in rules])

    def list_alert_rules_by_metric(self, metric_id: str) -> Result:
        rules = self._rule_store.list_by_metric(metric_id)
        return Result.ok([r.to_dict() for r in rules])

    def update_alert_rule(self, rule_id: str, updates: Dict[str, Any]) -> Result:
        if 'rule_type' in updates:
            try:
                updates['rule_type'] = AlertRuleType(updates['rule_type'])
            except ValueError:
                return Result.fail(
                    ErrorCode.INVALID_INPUT,
                    f"Invalid rule type: {updates['rule_type']}"
                )
        
        return self._rule_store.update(rule_id, updates)

    def delete_alert_rule(self, rule_id: str) -> Result:
        return self._rule_store.delete(rule_id)

    # 指标数据管理
    def add_metric_data(self, metric_id: str, value: float, 
                         timestamp: Optional[datetime] = None) -> Result:
        metric = self._metric_store.get(metric_id)
        if not metric:
            return Result.fail(
                ErrorCode.NOT_FOUND,
                f"Metric {metric_id} not found"
            )
        
        data = MetricData(
            metric_id=metric_id,
            value=value,
            timestamp=timestamp or datetime.now()
        )
        return self._data_store.add(data)

    def get_metric_data(self, metric_id: str, start_time: Optional[datetime] = None,
                        end_time: Optional[datetime] = None) -> Result:
        data = self._data_store.get_by_metric(metric_id, start_time, end_time)
        return Result.ok([d.to_dict() for d in data])

    # 离线断点管理
    def record_device_offline(self, device_id: str) -> Result:
        return self._breakpoint_manager.record_breakpoint(device_id)

    def restore_device_online(self, device_id: str) -> Result:
        return self._breakpoint_manager.restore_breakpoint(device_id)

    def get_offline_devices(self) -> Result:
        devices = self._breakpoint_manager.list_offline_devices()
        return Result.ok(devices)

    # 阈值刷新
    def refresh_threshold(self, rule_id: str) -> Result:
        return self._threshold_manager.refresh_threshold(rule_id)

    def refresh_all_thresholds(self) -> Result:
        return self._threshold_manager.refresh_all_thresholds()

    # 图表筛选
    def filter_metric_data(self, metric_id: str, start_time: Optional[datetime] = None,
                           end_time: Optional[datetime] = None, 
                           value_min: Optional[float] = None,
                           value_max: Optional[float] = None) -> Result:
        return self._chart_filter.filter_metric_data(
            metric_id, start_time, end_time, value_min, value_max
        )

    def filter_by_device(self, device_id: str, metric_ids: Optional[List[str]] = None,
                         start_time: Optional[datetime] = None,
                         end_time: Optional[datetime] = None) -> Result:
        return self._chart_filter.filter_by_device(
            device_id, metric_ids, start_time, end_time
        )

    def aggregate_data(self, metric_id: str, start_time: Optional[datetime] = None,
                       end_time: Optional[datetime] = None, 
                       interval: str = "1h") -> Result:
        return self._chart_filter.aggregate_data(
            metric_id, start_time, end_time, interval
        )


# ==================== 示例数据加载 ====================
def load_data(path: str) -> pd.DataFrame:
    return pd.read_csv(path)


def summarize(df: pd.DataFrame) -> dict:
    return {"rows": len(df)}
