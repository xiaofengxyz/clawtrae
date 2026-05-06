import pytest
import pandas as pd
import numpy as np
from datetime import datetime, timedelta

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from data_loader import (
    generate_sample_fulfillment_data,
    load_fulfillment_data,
    filter_data,
    calculate_ontime_rate_by_date,
    calculate_ontime_rate_by_warehouse,
    calculate_ontime_rate_by_carrier,
    get_exception_summary,
    get_exception_orders,
    get_unique_values,
    get_date_range,
    KPI_DEFINITIONS
)


class TestGenerateSampleFulfillmentData:
    def test_generates_dataframe_with_correct_columns(self):
        df = generate_sample_fulfillment_data(num_orders=100)
        
        expected_columns = [
            "order_id", "order_date", "warehouse", "carrier",
            "promised_delivery_date", "actual_delivery_date", "on_time",
            "order_value", "items_count", "is_exception",
            "exception_type", "exception_reason", "city"
        ]
        
        for col in expected_columns:
            assert col in df.columns, f"缺少列: {col}"
    
    def test_generates_correct_number_of_orders(self):
        num_orders = 150
        df = generate_sample_fulfillment_data(num_orders=num_orders)
        assert len(df) == num_orders
    
    def test_custom_warehouses_are_used(self):
        custom_warehouses = ["CUSTOM-WH-1", "CUSTOM-WH-2"]
        df = generate_sample_fulfillment_data(warehouses=custom_warehouses, num_orders=100)
        
        unique_wh = df["warehouse"].unique()
        for wh in unique_wh:
            assert wh in custom_warehouses, f"意外的仓库: {wh}"
    
    def test_custom_carriers_are_used(self):
        custom_carriers = ["测试承运商1", "测试承运商2"]
        df = generate_sample_fulfillment_data(carriers=custom_carriers, num_orders=100)
        
        unique_carrier = df["carrier"].unique()
        for carrier in unique_carrier:
            assert carrier in custom_carriers, f"意外的承运商: {carrier}"
    
    def test_on_time_calculation_is_correct(self):
        df = generate_sample_fulfillment_data(num_orders=100)
        
        for _, row in df.iterrows():
            promised = datetime.strptime(row["promised_delivery_date"], "%Y-%m-%d")
            actual = datetime.strptime(row["actual_delivery_date"], "%Y-%m-%d")
            expected_on_time = actual <= promised
            assert row["on_time"] == expected_on_time, "准时状态计算错误"


class TestLoadFulfillmentData:
    def test_loads_sample_data_when_no_path(self):
        df = load_fulfillment_data(use_sample=True, sample_params={"num_orders": 50})
        assert isinstance(df, pd.DataFrame)
        assert len(df) == 50
    
    def test_raises_error_when_no_path_and_no_sample(self):
        with pytest.raises(ValueError, match="必须提供数据路径或启用示例数据"):
            load_fulfillment_data(use_sample=False)


class TestFilterData:
    @pytest.fixture
    def sample_df(self):
        return generate_sample_fulfillment_data(
            warehouses=["WH-A", "WH-B", "WH-C"],
            carriers=["承运商1", "承运商2"],
            start_date="2024-01-01",
            end_date="2024-01-10",
            num_orders=200
        )
    
    def test_filters_by_single_warehouse(self, sample_df):
        filtered = filter_data(sample_df, warehouses=["WH-A"])
        assert len(filtered) > 0
        assert all(filtered["warehouse"] == "WH-A")
    
    def test_filters_by_multiple_warehouses(self, sample_df):
        filtered = filter_data(sample_df, warehouses=["WH-A", "WH-B"])
        unique_wh = filtered["warehouse"].unique()
        assert "WH-C" not in unique_wh
        assert "WH-A" in unique_wh or "WH-B" in unique_wh
    
    def test_filters_by_carrier(self, sample_df):
        filtered = filter_data(sample_df, carriers=["承运商1"])
        assert all(filtered["carrier"] == "承运商1")
    
    def test_filters_by_date_range(self, sample_df):
        start_date = "2024-01-03"
        end_date = "2024-01-07"
        
        filtered = filter_data(
            sample_df, 
            start_date=start_date, 
            end_date=end_date
        )
        
        assert all(filtered["order_date"] >= start_date)
        assert all(filtered["order_date"] <= end_date)
    
    def test_combined_filters(self, sample_df):
        filtered = filter_data(
            sample_df,
            warehouses=["WH-A"],
            carriers=["承运商1"],
            start_date="2024-01-01",
            end_date="2024-01-05"
        )
        
        if len(filtered) > 0:
            assert all(filtered["warehouse"] == "WH-A")
            assert all(filtered["carrier"] == "承运商1")
    
    def test_empty_filters_returns_all_data(self, sample_df):
        filtered = filter_data(sample_df)
        assert len(filtered) == len(sample_df)


class TestCalculateOntimeRateByDate:
    def test_returns_empty_dataframe_when_input_empty(self):
        empty_df = pd.DataFrame()
        result = calculate_ontime_rate_by_date(empty_df)
        assert result.empty
        assert list(result.columns) == ["order_date", "total_orders", "ontime_orders", "ontime_rate"]
    
    def test_calculates_correct_ontime_rate(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-01", "2024-01-02", "2024-01-02"],
            "order_id": [1, 2, 3, 4],
            "on_time": [True, False, True, True]
        }
        df = pd.DataFrame(data)
        
        result = calculate_ontime_rate_by_date(df)
        
        jan_1 = result[result["order_date"] == "2024-01-01"]
        assert jan_1["ontime_rate"].values[0] == 50.0
        
        jan_2 = result[result["order_date"] == "2024-01-02"]
        assert jan_2["ontime_rate"].values[0] == 100.0


class TestCalculateOntimeRateByWarehouse:
    def test_returns_empty_dataframe_when_input_empty(self):
        empty_df = pd.DataFrame()
        result = calculate_ontime_rate_by_warehouse(empty_df)
        assert result.empty
        assert list(result.columns) == ["warehouse", "total_orders", "ontime_orders", "ontime_rate"]
    
    def test_returns_sorted_by_ontime_rate_desc(self):
        data = {
            "warehouse": ["WH-A", "WH-A", "WH-B", "WH-B"],
            "order_id": [1, 2, 3, 4],
            "on_time": [True, False, True, True]
        }
        df = pd.DataFrame(data)
        
        result = calculate_ontime_rate_by_warehouse(df)
        
        assert result.iloc[0]["warehouse"] == "WH-B"
        assert result.iloc[0]["ontime_rate"] == 100.0
        assert result.iloc[1]["warehouse"] == "WH-A"
        assert result.iloc[1]["ontime_rate"] == 50.0


class TestCalculateOntimeRateByCarrier:
    def test_returns_empty_dataframe_when_input_empty(self):
        empty_df = pd.DataFrame()
        result = calculate_ontime_rate_by_carrier(empty_df)
        assert result.empty
        assert list(result.columns) == ["carrier", "total_orders", "ontime_orders", "ontime_rate"]
    
    def test_calculates_correctly(self):
        data = {
            "carrier": ["承运商1", "承运商1", "承运商2"],
            "order_id": [1, 2, 3],
            "on_time": [True, False, True]
        }
        df = pd.DataFrame(data)
        
        result = calculate_ontime_rate_by_carrier(df)
        
        carrier1 = result[result["carrier"] == "承运商1"]
        assert carrier1["ontime_rate"].values[0] == 50.0
        
        carrier2 = result[result["carrier"] == "承运商2"]
        assert carrier2["ontime_rate"].values[0] == 100.0


class TestGetExceptionSummary:
    def test_returns_empty_dataframe_when_input_empty(self):
        empty_df = pd.DataFrame()
        result = get_exception_summary(empty_df)
        assert result.empty
        assert list(result.columns) == ["exception_type", "count", "percentage"]
    
    def test_returns_empty_when_no_exceptions(self):
        data = {
            "order_id": [1, 2, 3],
            "is_exception": [False, False, False],
            "exception_type": [None, None, None]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_summary(df)
        assert result.empty
    
    def test_calculates_exception_summary(self):
        data = {
            "order_id": [1, 2, 3, 4, 5],
            "is_exception": [True, True, True, False, False],
            "exception_type": ["延迟配送", "延迟配送", "货物损坏", None, None]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_summary(df)
        
        assert len(result) == 2
        
        delayed = result[result["exception_type"] == "延迟配送"]
        assert delayed["count"].values[0] == 2
        assert delayed["percentage"].values[0] == pytest.approx(66.67, 0.01)
        
        damaged = result[result["exception_type"] == "货物损坏"]
        assert damaged["count"].values[0] == 1
        assert damaged["percentage"].values[0] == pytest.approx(33.33, 0.01)


class TestGetExceptionOrders:
    def test_returns_empty_dataframe_when_input_empty(self):
        empty_df = pd.DataFrame()
        result = get_exception_orders(empty_df)
        assert result.empty
    
    def test_filters_only_exception_orders(self):
        data = {
            "order_id": ["ORD-001", "ORD-002", "ORD-003"],
            "order_date": ["2024-01-01", "2024-01-02", "2024-01-03"],
            "warehouse": ["WH-A", "WH-B", "WH-A"],
            "carrier": ["承运商1", "承运商2", "承运商1"],
            "is_exception": [True, False, True],
            "exception_type": ["延迟配送", None, "货物损坏"],
            "exception_reason": ["天气原因", None, "包装破损"],
            "order_value": [100, 200, 300]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_orders(df)
        
        assert len(result) == 2
        assert all(result["is_exception"] == True)
    
    def test_filters_by_exception_type(self):
        data = {
            "order_id": ["ORD-001", "ORD-002", "ORD-003"],
            "order_date": ["2024-01-01", "2024-01-02", "2024-01-03"],
            "warehouse": ["WH-A", "WH-B", "WH-A"],
            "carrier": ["承运商1", "承运商2", "承运商1"],
            "is_exception": [True, True, True],
            "exception_type": ["延迟配送", "延迟配送", "货物损坏"],
            "exception_reason": ["天气原因", "仓库延迟", "包装破损"],
            "order_value": [100, 200, 300]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_orders(df, exception_type="延迟配送")
        
        assert len(result) == 2
        assert all(result["exception_type"] == "延迟配送")


class TestGetUniqueValues:
    def test_returns_empty_list_when_df_empty(self):
        empty_df = pd.DataFrame()
        result = get_unique_values(empty_df, "warehouse")
        assert result == []
    
    def test_returns_empty_list_when_column_not_exist(self):
        df = pd.DataFrame({"col1": [1, 2, 3]})
        result = get_unique_values(df, "nonexistent")
        assert result == []
    
    def test_returns_sorted_unique_values(self):
        data = {
            "warehouse": ["WH-B", "WH-A", "WH-C", "WH-A"]
        }
        df = pd.DataFrame(data)
        
        result = get_unique_values(df, "warehouse")
        assert result == ["WH-A", "WH-B", "WH-C"]


class TestGetDateRange:
    def test_returns_default_range_when_df_empty(self):
        empty_df = pd.DataFrame()
        start, end = get_date_range(empty_df)
        
        today = datetime.now()
        expected_start = (today - timedelta(days=30)).strftime("%Y-%m-%d")
        expected_end = today.strftime("%Y-%m-%d")
        
        assert start == expected_start
        assert end == expected_end
    
    def test_returns_correct_date_range(self):
        data = {
            "order_date": ["2024-01-05", "2024-01-10", "2024-01-01"]
        }
        df = pd.DataFrame(data)
        
        start, end = get_date_range(df)
        assert start == "2024-01-01"
        assert end == "2024-01-10"


class TestKPIDefinitions:
    def test_contains_expected_sections(self):
        assert "准时率" in KPI_DEFINITIONS
        assert "异常订单" in KPI_DEFINITIONS
        assert "筛选器联动逻辑" in KPI_DEFINITIONS
    
    def test_ontime_rate_definition_has_required_fields(self):
        ontime_def = KPI_DEFINITIONS["准时率"]
        assert "计算公式" in ontime_def
        assert "数据口径" in ontime_def
        assert "统计维度" in ontime_def
    
    def test_exception_definition_has_type_explanations(self):
        exception_def = KPI_DEFINITIONS["异常订单"]
        assert "类型说明" in exception_def
        assert isinstance(exception_def["类型说明"], list)
        assert len(exception_def["类型说明"]) > 0
