import pytest
import json
import os
import tempfile
from datetime import datetime, timedelta
from app import (
    IoTMonitoringApp, 
    DeviceStatus, 
    AlertRuleType, 
    ErrorCode, 
    Result,
    BaseStore,
    DeviceStore,
    MetricStore,
    AlertRuleStore,
    MetricDataStore,
    OfflineBreakpointManager,
    ThresholdRefreshManager,
    ChartFilter
)


class TestBaseStore:
    def test_add_item(self):
        store = BaseStore()
        result = store._add("test_item", "item1")
        assert result.success == True
        assert result.data == "test_item"
    
    def test_add_duplicate_item(self):
        store = BaseStore()
        store._add("test_item", "item1")
        result = store._add("another_item", "item1")
        assert result.success == False
        assert result.error_code == ErrorCode.ALREADY_EXISTS
    
    def test_get_item(self):
        store = BaseStore()
        store._add("test_item", "item1")
        item = store._get_by_id("item1")
        assert item == "test_item"
    
    def test_get_nonexistent_item(self):
        store = BaseStore()
        item = store._get_by_id("nonexistent")
        assert item is None
    
    def test_list_items(self):
        store = BaseStore()
        store._add("item1", "id1")
        store._add("item2", "id2")
        items = store._list_all()
        assert len(items) == 2
    
    def test_update_item(self):
        store = BaseStore()
        
        class TestItem:
            def __init__(self):
                self.name = "original"
        
        item = TestItem()
        store._add(item, "id1")
        
        result = store._update("id1", {"name": "updated"})
        assert result.success == True
        assert result.data.name == "updated"
    
    def test_update_nonexistent_item(self):
        store = BaseStore()
        result = store._update("nonexistent", {"name": "updated"})
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_delete_item(self):
        store = BaseStore()
        store._add("item1", "id1")
        result = store._delete("id1")
        assert result.success == True
        assert store._get_by_id("id1") is None
    
    def test_delete_nonexistent_item(self):
        store = BaseStore()
        result = store._delete("nonexistent")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND


class TestErrorCode:
    def test_error_code_values(self):
        assert ErrorCode.SUCCESS.value == 0
        assert ErrorCode.NOT_FOUND.value == 1
        assert ErrorCode.ALREADY_EXISTS.value == 2
        assert ErrorCode.INVALID_INPUT.value == 3
        assert ErrorCode.INTERNAL_ERROR.value == 4
        assert ErrorCode.OFFLINE.value == 5
        assert ErrorCode.THRESHOLD_ERROR.value == 6
        assert ErrorCode.FILTER_ERROR.value == 7


class TestResult:
    def test_ok_result(self):
        result = Result.ok({"data": "test"})
        assert result.success == True
        assert result.data == {"data": "test"}
        assert result.error_code == ErrorCode.SUCCESS
    
    def test_fail_result(self):
        result = Result.fail(ErrorCode.NOT_FOUND, "Item not found")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
        assert result.error_message == "Item not found"


class TestDeviceManagement:
    def setup_method(self):
        self.app = IoTMonitoringApp()
    
    def test_create_device(self):
        result = self.app.create_device("dev_001", "Temperature Sensor", {"location": "Room A"})
        assert result.success == True
        assert result.data.id == "dev_001"
        assert result.data.name == "Temperature Sensor"
    
    def test_create_device_missing_id(self):
        result = self.app.create_device("", "Temperature Sensor")
        assert result.success == False
        assert result.error_code == ErrorCode.INVALID_INPUT
    
    def test_create_device_duplicate(self):
        self.app.create_device("dev_001", "Temperature Sensor")
        result = self.app.create_device("dev_001", "Another Sensor")
        assert result.success == False
        assert result.error_code == ErrorCode.ALREADY_EXISTS
    
    def test_get_device(self):
        self.app.create_device("dev_001", "Temperature Sensor")
        result = self.app.get_device("dev_001")
        assert result.success == True
        assert result.data["id"] == "dev_001"
        assert result.data["name"] == "Temperature Sensor"
    
    def test_get_nonexistent_device(self):
        result = self.app.get_device("nonexistent")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_list_devices(self):
        self.app.create_device("dev_001", "Sensor 1")
        self.app.create_device("dev_002", "Sensor 2")
        result = self.app.list_devices()
        assert result.success == True
        assert len(result.data) == 2
    
    def test_update_device(self):
        self.app.create_device("dev_001", "Temperature Sensor")
        result = self.app.update_device("dev_001", {"name": "Updated Sensor"})
        assert result.success == True
        
        get_result = self.app.get_device("dev_001")
        assert get_result.data["name"] == "Updated Sensor"
    
    def test_delete_device(self):
        self.app.create_device("dev_001", "Temperature Sensor")
        result = self.app.delete_device("dev_001")
        assert result.success == True
        
        get_result = self.app.get_device("dev_001")
        assert get_result.success == False


class TestMetricManagement:
    def setup_method(self):
        self.app = IoTMonitoringApp()
        self.app.create_device("dev_001", "Temperature Sensor")
    
    def test_create_metric(self):
        result = self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
        assert result.success == True
        assert result.data.id == "met_001"
        assert result.data.name == "Temperature"
    
    def test_create_metric_missing_fields(self):
        result = self.app.create_metric("", "Temperature", "dev_001", "°C")
        assert result.success == False
        assert result.error_code == ErrorCode.INVALID_INPUT
    
    def test_create_metric_nonexistent_device(self):
        result = self.app.create_metric("met_001", "Temperature", "nonexistent", "°C")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_get_metric(self):
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
        result = self.app.get_metric("met_001")
        assert result.success == True
        assert result.data["id"] == "met_001"
    
    def test_list_metrics(self):
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
        self.app.create_metric("met_002", "Humidity", "dev_001", "%")
        result = self.app.list_metrics()
        assert result.success == True
        assert len(result.data) == 2
    
    def test_list_metrics_by_device(self):
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
        self.app.create_metric("met_002", "Humidity", "dev_001", "%")
        self.app.create_device("dev_002", "Another Sensor")
        self.app.create_metric("met_003", "Pressure", "dev_002", "kPa")
        
        result = self.app.list_metrics_by_device("dev_001")
        assert result.success == True
        assert len(result.data) == 2
    
    def test_update_metric(self):
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
        result = self.app.update_metric("met_001", {"name": "Updated Metric"})
        assert result.success == True
        
        get_result = self.app.get_metric("met_001")
        assert get_result.data["name"] == "Updated Metric"
    
    def test_delete_metric(self):
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
        result = self.app.delete_metric("met_001")
        assert result.success == True
        
        get_result = self.app.get_metric("met_001")
        assert get_result.success == False


class TestAlertRuleManagement:
    def setup_method(self):
        self.app = IoTMonitoringApp()
        self.app.create_device("dev_001", "Temperature Sensor")
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
    
    def test_create_alert_rule(self):
        result = self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        assert result.success == True
        assert result.data.id == "rule_001"
        assert result.data.name == "High Temperature"
    
    def test_create_alert_rule_invalid_type(self):
        result = self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "invalid_type", 30.0
        )
        assert result.success == False
        assert result.error_code == ErrorCode.INVALID_INPUT
    
    def test_create_alert_rule_nonexistent_metric(self):
        result = self.app.create_alert_rule(
            "rule_001", "High Temperature", "nonexistent", "gt", 30.0
        )
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_get_alert_rule(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        result = self.app.get_alert_rule("rule_001")
        assert result.success == True
        assert result.data["id"] == "rule_001"
    
    def test_list_alert_rules(self):
        self.app.create_alert_rule("rule_001", "High Temperature", "met_001", "gt", 30.0)
        self.app.create_alert_rule("rule_002", "Low Temperature", "met_001", "lt", 10.0)
        result = self.app.list_alert_rules()
        assert result.success == True
        assert len(result.data) == 2
    
    def test_list_alert_rules_by_metric(self):
        self.app.create_alert_rule("rule_001", "High Temperature", "met_001", "gt", 30.0)
        self.app.create_alert_rule("rule_002", "Low Temperature", "met_001", "lt", 10.0)
        
        result = self.app.list_alert_rules_by_metric("met_001")
        assert result.success == True
        assert len(result.data) == 2
    
    def test_update_alert_rule(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        result = self.app.update_alert_rule("rule_001", {"threshold": 35.0})
        assert result.success == True
        
        get_result = self.app.get_alert_rule("rule_001")
        assert get_result.data["threshold"] == 35.0
    
    def test_delete_alert_rule(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        result = self.app.delete_alert_rule("rule_001")
        assert result.success == True
        
        get_result = self.app.get_alert_rule("rule_001")
        assert get_result.success == False


class TestMetricData:
    def setup_method(self):
        self.app = IoTMonitoringApp()
        self.app.create_device("dev_001", "Temperature Sensor")
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
    
    def test_add_metric_data(self):
        result = self.app.add_metric_data("met_001", 25.0)
        assert result.success == True
        assert result.data.value == 25.0
    
    def test_add_metric_data_with_timestamp(self):
        timestamp = datetime.now() - timedelta(hours=1)
        result = self.app.add_metric_data("met_001", 25.0, timestamp)
        assert result.success == True
        assert result.data.timestamp == timestamp
    
    def test_add_metric_data_nonexistent_metric(self):
        result = self.app.add_metric_data("nonexistent", 25.0)
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_get_metric_data(self):
        self.app.add_metric_data("met_001", 25.0)
        self.app.add_metric_data("met_001", 26.0)
        self.app.add_metric_data("met_001", 27.0)
        
        result = self.app.get_metric_data("met_001")
        assert result.success == True
        assert len(result.data) == 3
    
    def test_get_metric_data_with_time_range(self):
        now = datetime.now()
        hour_ago = now - timedelta(hours=1)
        two_hours_ago = now - timedelta(hours=2)
        
        self.app.add_metric_data("met_001", 25.0, two_hours_ago)
        self.app.add_metric_data("met_001", 26.0, hour_ago)
        self.app.add_metric_data("met_001", 27.0, now)
        
        result = self.app.get_metric_data("met_001", hour_ago, now)
        assert result.success == True
        assert len(result.data) == 2


class TestOfflineBreakpoint:
    def setup_method(self):
        self.app = IoTMonitoringApp()
        self.app.create_device("dev_001", "Temperature Sensor")
    
    def test_record_offline_breakpoint(self):
        result = self.app.record_device_offline("dev_001")
        assert result.success == True
        assert "breakpoint_time" in result.data
        
        device_result = self.app.get_device("dev_001")
        assert device_result.data["status"] == DeviceStatus.OFFLINE.value
    
    def test_record_offline_nonexistent_device(self):
        result = self.app.record_device_offline("nonexistent")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_restore_online_breakpoint(self):
        self.app.record_device_offline("dev_001")
        result = self.app.restore_device_online("dev_001")
        assert result.success == True
        assert "breakpoint_time" in result.data
        assert "offline_duration" in result.data
        
        device_result = self.app.get_device("dev_001")
        assert device_result.data["status"] == DeviceStatus.ONLINE.value
    
    def test_restore_nonexistent_breakpoint(self):
        result = self.app.restore_device_online("dev_001")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_get_offline_devices(self):
        self.app.create_device("dev_002", "Humidity Sensor")
        self.app.record_device_offline("dev_001")
        self.app.record_device_offline("dev_002")
        
        result = self.app.get_offline_devices()
        assert result.success == True
        assert len(result.data) == 2
        assert result.data[0]["device_id"] in ["dev_001", "dev_002"]
    
    def test_breakpoint_persistence(self):
        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
            temp_path = f.name
        
        try:
            app1 = IoTMonitoringApp(persistence_path=temp_path)
            app1.create_device("dev_001", "Temperature Sensor")
            app1.record_device_offline("dev_001")
            
            app2 = IoTMonitoringApp(persistence_path=temp_path)
            app2.create_device("dev_001", "Temperature Sensor")
            
            result = app2.get_offline_devices()
            assert result.success == True
            assert len(result.data) == 1
            assert result.data[0]["device_id"] == "dev_001"
        finally:
            if os.path.exists(temp_path):
                os.remove(temp_path)


class TestThresholdRefresh:
    def setup_method(self):
        self.app = IoTMonitoringApp()
        self.app.create_device("dev_001", "Temperature Sensor")
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
    
    def test_refresh_threshold_triggered(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        self.app.add_metric_data("met_001", 35.0)
        
        result = self.app.refresh_threshold("rule_001")
        assert result.success == True
        assert result.data["is_triggered"] == True
        assert result.data["current_value"] == 35.0
        assert result.data["threshold"] == 30.0
    
    def test_refresh_threshold_not_triggered(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        self.app.add_metric_data("met_001", 25.0)
        
        result = self.app.refresh_threshold("rule_001")
        assert result.success == True
        assert result.data["is_triggered"] == False
    
    def test_refresh_threshold_nonexistent_rule(self):
        result = self.app.refresh_threshold("nonexistent")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_refresh_threshold_no_data(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        
        result = self.app.refresh_threshold("rule_001")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_refresh_threshold_disabled_rule(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0, enabled=False
        )
        self.app.add_metric_data("met_001", 35.0)
        
        result = self.app.refresh_threshold("rule_001")
        assert result.success == False
        assert result.error_code == ErrorCode.THRESHOLD_ERROR
    
    def test_refresh_all_thresholds(self):
        self.app.create_alert_rule(
            "rule_001", "High Temperature", "met_001", "gt", 30.0
        )
        self.app.create_alert_rule(
            "rule_002", "Low Temperature", "met_001", "lt", 10.0
        )
        self.app.add_metric_data("met_001", 35.0)
        
        result = self.app.refresh_all_thresholds()
        assert result.success == True
        assert result.data["refreshed"] == 2
        assert len(result.data["results"]) == 2
        assert len(result.data["errors"]) == 0
    
    def test_threshold_rule_types(self):
        test_cases = [
            ("gt", 35.0, 30.0, True),
            ("gt", 25.0, 30.0, False),
            ("lt", 25.0, 30.0, True),
            ("lt", 35.0, 30.0, False),
            ("gte", 30.0, 30.0, True),
            ("gte", 29.0, 30.0, False),
            ("lte", 30.0, 30.0, True),
            ("lte", 31.0, 30.0, False),
            ("eq", 30.0, 30.0, True),
            ("eq", 31.0, 30.0, False),
            ("ne", 31.0, 30.0, True),
            ("ne", 30.0, 30.0, False),
        ]
        
        for rule_type, value, threshold, expected in test_cases:
            self.app.create_alert_rule(
                f"rule_{rule_type}", f"Test {rule_type}", "met_001", rule_type, threshold
            )
            self.app.add_metric_data("met_001", value)
            
            result = self.app.refresh_threshold(f"rule_{rule_type}")
            assert result.success == True
            assert result.data["is_triggered"] == expected, \
                f"Failed for {rule_type}: value={value}, threshold={threshold}, expected={expected}"
            
            self.app.delete_alert_rule(f"rule_{rule_type}")


class TestChartFilter:
    def setup_method(self):
        self.app = IoTMonitoringApp()
        self.app.create_device("dev_001", "Temperature Sensor")
        self.app.create_metric("met_001", "Temperature", "dev_001", "°C")
        self.app.create_metric("met_002", "Humidity", "dev_001", "%")
        
        now = datetime.now()
        for i in range(10):
            self.app.add_metric_data("met_001", 20.0 + i * 0.5, now - timedelta(minutes=10 - i))
            self.app.add_metric_data("met_002", 50.0 + i * 2.0, now - timedelta(minutes=10 - i))
    
    def test_filter_metric_data(self):
        result = self.app.filter_metric_data("met_001")
        assert result.success == True
        assert result.data["metric_id"] == "met_001"
        assert result.data["count"] == 10
        assert len(result.data["data"]) == 10
    
    def test_filter_metric_data_nonexistent(self):
        result = self.app.filter_metric_data("nonexistent")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_filter_metric_data_with_time_range(self):
        now = datetime.now()
        five_minutes_ago = now - timedelta(minutes=5)
        
        result = self.app.filter_metric_data("met_001", five_minutes_ago, now)
        assert result.success == True
        assert result.data["count"] <= 10
    
    def test_filter_metric_data_with_value_range(self):
        result = self.app.filter_metric_data("met_001", value_min=22.0, value_max=24.0)
        assert result.success == True
        
        for item in result.data["data"]:
            assert 22.0 <= item["value"] <= 24.0
    
    def test_filter_by_device(self):
        result = self.app.filter_by_device("dev_001")
        assert result.success == True
        assert result.data["device_id"] == "dev_001"
        assert result.data["metrics_count"] == 2
    
    def test_filter_by_device_nonexistent(self):
        result = self.app.filter_by_device("nonexistent")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_filter_by_device_specific_metrics(self):
        result = self.app.filter_by_device("dev_001", metric_ids=["met_001"])
        assert result.success == True
        assert result.data["metrics_count"] == 1
        assert result.data["metrics"][0]["metric_id"] == "met_001"
    
    def test_aggregate_data(self):
        result = self.app.aggregate_data("met_001", interval="1h")
        assert result.success == True
        assert result.data["metric_id"] == "met_001"
        assert result.data["interval"] == "1h"
        
        if len(result.data["aggregations"]) > 0:
            agg = result.data["aggregations"][0]
            assert "count" in agg
            assert "min" in agg
            assert "max" in agg
            assert "avg" in agg
            assert "sum" in agg
    
    def test_aggregate_data_nonexistent(self):
        result = self.app.aggregate_data("nonexistent")
        assert result.success == False
        assert result.error_code == ErrorCode.NOT_FOUND
    
    def test_aggregate_data_empty(self):
        self.app.create_device("dev_002", "Another Sensor")
        self.app.create_metric("met_003", "Pressure", "dev_002", "kPa")
        
        result = self.app.aggregate_data("met_003")
        assert result.success == True
        assert result.data["aggregations"] == []
    
    def test_aggregate_data_different_intervals(self):
        intervals = ["30s", "1m", "5m", "1h", "1d"]
        
        for interval in intervals:
            result = self.app.aggregate_data("met_001", interval=interval)
            assert result.success == True
            assert result.data["interval"] == interval


class TestIntegration:
    def setup_method(self):
        self.app = IoTMonitoringApp()
    
    def test_full_workflow(self):
        device_result = self.app.create_device("dev_001", "Main Sensor", {"location": "Server Room"})
        assert device_result.success == True
        
        metric_result = self.app.create_metric("met_001", "CPU Temperature", "dev_001", "°C")
        assert metric_result.success == True
        
        rule_result = self.app.create_alert_rule(
            "rule_001", "High CPU Temp", "met_001", "gt", 80.0
        )
        assert rule_result.success == True
        
        self.app.add_metric_data("met_001", 75.0)
        self.app.add_metric_data("met_001", 78.0)
        self.app.add_metric_data("met_001", 85.0)
        
        refresh_result = self.app.refresh_threshold("rule_001")
        assert refresh_result.success == True
        assert refresh_result.data["is_triggered"] == True
        
        offline_result = self.app.record_device_offline("dev_001")
        assert offline_result.success == True
        
        restore_result = self.app.restore_device_online("dev_001")
        assert restore_result.success == True
        
        filter_result = self.app.filter_metric_data("met_001", value_min=70.0, value_max=90.0)
        assert filter_result.success == True
        assert filter_result.data["count"] == 3
    
    def test_thread_safety(self):
        import threading
        
        for i in range(5):
            self.app.create_device(f"dev_{i:03d}", f"Device {i}")
        
        def add_devices():
            for i in range(5, 10):
                self.app.create_device(f"dev_{i:03d}", f"Device {i}")
        
        def add_metrics():
            for i in range(5):
                self.app.create_metric(f"met_{i:03d}", f"Metric {i}", f"dev_{i:03d}", "units")
        
        threads = []
        threads.append(threading.Thread(target=add_devices))
        threads.append(threading.Thread(target=add_metrics))
        
        for t in threads:
            t.start()
        
        for t in threads:
            t.join()
        
        devices_result = self.app.list_devices()
        assert devices_result.success == True
        assert len(devices_result.data) == 10
        
        metrics_result = self.app.list_metrics()
        assert metrics_result.success == True
        assert len(metrics_result.data) == 5


def test_placeholder():
    assert True
