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


class TestDateClosedIntervalFiltering:
    @pytest.fixture
    def date_boundary_df(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-05", "2024-01-10", "2024-01-15", "2024-01-20"],
            "order_id": [1, 2, 3, 4, 5],
            "warehouse": ["WH-A", "WH-B", "WH-A", "WH-B", "WH-A"],
            "carrier": ["承运商1", "承运商2", "承运商1", "承运商2", "承运商1"],
            "on_time": [True, True, False, True, False],
            "is_exception": [False, False, True, False, True]
        }
        return pd.DataFrame(data)
    
    def test_start_date_boundary_is_included(self, date_boundary_df):
        filtered = filter_data(date_boundary_df, start_date="2024-01-05", end_date="2024-01-15")
        assert "2024-01-05" in filtered["order_date"].values
        assert "2024-01-15" in filtered["order_date"].values
    
    def test_end_date_boundary_is_included(self, date_boundary_df):
        filtered = filter_data(date_boundary_df, start_date="2024-01-10", end_date="2024-01-20")
        assert "2024-01-10" in filtered["order_date"].values
        assert "2024-01-20" in filtered["order_date"].values
    
    def test_exact_date_match_returns_single_row(self, date_boundary_df):
        filtered = filter_data(date_boundary_df, start_date="2024-01-05", end_date="2024-01-05")
        assert len(filtered) == 1
        assert filtered["order_date"].values[0] == "2024-01-05"
    
    def test_dates_outside_range_are_excluded(self, date_boundary_df):
        filtered = filter_data(date_boundary_df, start_date="2024-01-06", end_date="2024-01-14")
        assert "2024-01-05" not in filtered["order_date"].values
        assert "2024-01-15" not in filtered["order_date"].values
    
    def test_datetime_type_date_filtering(self):
        data = {
            "order_date": pd.to_datetime(["2024-01-01", "2024-01-05", "2024-01-10"]),
            "order_id": [1, 2, 3]
        }
        df = pd.DataFrame(data)
        
        filtered = filter_data(df, start_date="2024-01-05", end_date="2024-01-05")
        assert len(filtered) == 1
        assert pd.to_datetime(filtered["order_date"].values[0]).strftime("%Y-%m-%d") == "2024-01-05"


class TestEmptyResultHandling:
    def test_filter_data_returns_empty_when_no_match(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-02"],
            "order_id": [1, 2],
            "warehouse": ["WH-A", "WH-B"]
        }
        df = pd.DataFrame(data)
        
        filtered = filter_data(df, warehouses=["NONEXISTENT-WH"])
        assert filtered.empty
    
    def test_calculate_ontime_rate_by_date_empty_input(self):
        empty_df = pd.DataFrame()
        result = calculate_ontime_rate_by_date(empty_df)
        assert result.empty
        assert list(result.columns) == ["order_date", "total_orders", "ontime_orders", "ontime_rate"]
    
    def test_calculate_ontime_rate_by_warehouse_empty_input(self):
        empty_df = pd.DataFrame()
        result = calculate_ontime_rate_by_warehouse(empty_df)
        assert result.empty
        assert list(result.columns) == ["warehouse", "total_orders", "ontime_orders", "ontime_rate"]
    
    def test_calculate_ontime_rate_by_carrier_empty_input(self):
        empty_df = pd.DataFrame()
        result = calculate_ontime_rate_by_carrier(empty_df)
        assert result.empty
        assert list(result.columns) == ["carrier", "total_orders", "ontime_orders", "ontime_rate"]
    
    def test_get_exception_summary_empty_input(self):
        empty_df = pd.DataFrame()
        result = get_exception_summary(empty_df)
        assert result.empty
        assert list(result.columns) == ["exception_type", "count", "percentage"]
    
    def test_get_exception_summary_no_exceptions(self):
        data = {
            "order_id": [1, 2, 3],
            "is_exception": [False, False, False],
            "exception_type": [None, None, None]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_summary(df)
        assert result.empty
    
    def test_get_exception_orders_empty_input(self):
        empty_df = pd.DataFrame()
        result = get_exception_orders(empty_df)
        assert result.empty
        expected_columns = ["order_id", "order_date", "warehouse", "carrier", 
                           "exception_type", "exception_reason", "order_value"]
        for col in expected_columns:
            assert col in result.columns
    
    def test_get_exception_orders_no_exceptions(self):
        data = {
            "order_id": ["ORD-001", "ORD-002"],
            "order_date": ["2024-01-01", "2024-01-02"],
            "warehouse": ["WH-A", "WH-B"],
            "carrier": ["承运商1", "承运商2"],
            "is_exception": [False, False],
            "exception_type": [None, None],
            "exception_reason": [None, None],
            "order_value": [100, 200]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_orders(df)
        assert result.empty


class TestExceptionDrilldown:
    @pytest.fixture
    def exception_df(self):
        data = {
            "order_id": ["ORD-001", "ORD-002", "ORD-003", "ORD-004", "ORD-005"],
            "order_date": ["2024-01-05", "2024-01-03", "2024-01-07", "2024-01-02", "2024-01-10"],
            "warehouse": ["WH-A", "WH-B", "WH-A", "WH-B", "WH-A"],
            "carrier": ["承运商1", "承运商2", "承运商1", "承运商2", "承运商1"],
            "is_exception": [True, True, True, True, False],
            "exception_type": ["延迟配送", "货物损坏", "延迟配送", "包裹丢失", None],
            "exception_reason": ["天气原因", "包装破损", "仓库延迟", "分拣错误", None],
            "order_value": [100, 200, 300, 400, 500],
            "city": ["北京", "上海", "广州", "深圳", "杭州"]
        }
        return pd.DataFrame(data)
    
    def test_get_exception_orders_returns_only_exceptions(self, exception_df):
        result = get_exception_orders(exception_df)
        assert len(result) == 4
        assert all(result["is_exception"] == True)
    
    def test_get_exception_orders_filters_by_type(self, exception_df):
        result = get_exception_orders(exception_df, exception_type="延迟配送")
        assert len(result) == 2
        assert all(result["exception_type"] == "延迟配送")
    
    def test_get_exception_orders_returns_correct_columns(self, exception_df):
        result = get_exception_orders(exception_df)
        expected_columns = ["order_id", "order_date", "warehouse", "carrier", 
                           "exception_type", "exception_reason", "order_value", "city"]
        for col in expected_columns:
            assert col in result.columns
    
    def test_get_exception_orders_sorted_by_date_desc(self, exception_df):
        result = get_exception_orders(exception_df)
        dates = result["order_date"].tolist()
        assert dates == sorted(dates, reverse=True)
    
    def test_get_exception_orders_nonexistent_type_returns_empty(self, exception_df):
        result = get_exception_orders(exception_df, exception_type="不存在的异常类型")
        assert result.empty
    
    def test_get_exception_orders_with_filtered_data(self, exception_df):
        filtered = filter_data(exception_df, warehouses=["WH-A"])
        result = get_exception_orders(filtered)
        assert len(result) == 2
        assert all(result["warehouse"] == "WH-A")


class TestKPICalculation:
    def test_ontime_rate_calculation_with_zero_orders(self):
        data = {
            "order_date": [],
            "order_id": [],
            "on_time": []
        }
        df = pd.DataFrame(data)
        result = calculate_ontime_rate_by_date(df)
        assert result.empty
    
    def test_ontime_rate_calculation_with_all_late(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-01", "2024-01-02"],
            "order_id": [1, 2, 3],
            "on_time": [False, False, False]
        }
        df = pd.DataFrame(data)
        
        result = calculate_ontime_rate_by_date(df)
        
        jan_1 = result[result["order_date"] == "2024-01-01"]
        assert jan_1["ontime_rate"].values[0] == 0.0
        
        jan_2 = result[result["order_date"] == "2024-01-02"]
        assert jan_2["ontime_rate"].values[0] == 0.0
    
    def test_ontime_rate_calculation_with_all_on_time(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-01", "2024-01-02"],
            "order_id": [1, 2, 3],
            "on_time": [True, True, True]
        }
        df = pd.DataFrame(data)
        
        result = calculate_ontime_rate_by_date(df)
        
        jan_1 = result[result["order_date"] == "2024-01-01"]
        assert jan_1["ontime_rate"].values[0] == 100.0
        
        jan_2 = result[result["order_date"] == "2024-01-02"]
        assert jan_2["ontime_rate"].values[0] == 100.0
    
    def test_warehouse_ontime_rate_sorting(self):
        data = {
            "warehouse": ["WH-A", "WH-A", "WH-B", "WH-B", "WH-C", "WH-C"],
            "order_id": [1, 2, 3, 4, 5, 6],
            "on_time": [True, False, True, True, False, False]
        }
        df = pd.DataFrame(data)
        
        result = calculate_ontime_rate_by_warehouse(df)
        
        assert result.iloc[0]["warehouse"] == "WH-B"
        assert result.iloc[0]["ontime_rate"] == 100.0
        assert result.iloc[1]["warehouse"] == "WH-A"
        assert result.iloc[1]["ontime_rate"] == 50.0
        assert result.iloc[2]["warehouse"] == "WH-C"
        assert result.iloc[2]["ontime_rate"] == 0.0
    
    def test_exception_percentage_calculation(self):
        data = {
            "order_id": [1, 2, 3, 4, 5, 6],
            "is_exception": [True, True, True, True, True, True],
            "exception_type": ["延迟配送", "延迟配送", "延迟配送", "货物损坏", "货物损坏", "包裹丢失"]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_summary(df)
        
        delayed = result[result["exception_type"] == "延迟配送"]
        assert delayed["count"].values[0] == 3
        assert delayed["percentage"].values[0] == pytest.approx(50.0, 0.01)
        
        damaged = result[result["exception_type"] == "货物损坏"]
        assert damaged["count"].values[0] == 2
        assert damaged["percentage"].values[0] == pytest.approx(33.33, 0.01)
        
        lost = result[result["exception_type"] == "包裹丢失"]
        assert lost["count"].values[0] == 1
        assert lost["percentage"].values[0] == pytest.approx(16.67, 0.01)
    
    def test_exception_summary_sorted_by_count_desc(self):
        data = {
            "order_id": [1, 2, 3, 4, 5],
            "is_exception": [True, True, True, True, True],
            "exception_type": ["A", "B", "B", "C", "C"]
        }
        df = pd.DataFrame(data)
        
        result = get_exception_summary(df)
        
        assert result.iloc[0]["exception_type"] == "B"
        assert result.iloc[0]["count"] == 2
        assert result.iloc[1]["exception_type"] == "C"
        assert result.iloc[1]["count"] == 2
        assert result.iloc[2]["exception_type"] == "A"
        assert result.iloc[2]["count"] == 1


class TestBadDataHandling:
    def test_load_fulfillment_data_with_invalid_path_raises_error(self):
        with pytest.raises(FileNotFoundError):
            load_fulfillment_data(path="/nonexistent/path/data.csv", use_sample=False)
    
    def test_load_fulfillment_data_with_invalid_path_uses_sample_when_enabled(self, capsys):
        df = load_fulfillment_data(path="/nonexistent/path/data.csv", use_sample=True, sample_params={"num_orders": 10})
        assert isinstance(df, pd.DataFrame)
        assert len(df) == 10
        
        captured = capsys.readouterr()
        assert "未找到，使用示例数据" in captured.out
    
    def test_get_unique_values_with_nan_values(self):
        data = {
            "warehouse": ["WH-A", None, "WH-B", np.nan, "WH-A"]
        }
        df = pd.DataFrame(data)
        
        result = get_unique_values(df, "warehouse")
        assert result == ["WH-A", "WH-B"]
        assert None not in result
        assert np.nan not in result
    
    def test_get_date_range_with_datetime_and_string_mixed(self):
        data = {
            "order_date": pd.to_datetime(["2024-01-01", "2024-01-05", "2024-01-10"])
        }
        df = pd.DataFrame(data)
        
        start, end = get_date_range(df)
        assert start == "2024-01-01"
        assert end == "2024-01-10"
    
    def test_filter_data_with_none_values(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-02", "2024-01-03"],
            "order_id": [1, 2, 3],
            "warehouse": ["WH-A", None, "WH-B"]
        }
        df = pd.DataFrame(data)
        
        filtered = filter_data(df, warehouses=["WH-A"])
        assert len(filtered) == 1
        assert filtered["warehouse"].values[0] == "WH-A"
    
    def test_filter_data_with_empty_warehouse_list(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-02"],
            "order_id": [1, 2],
            "warehouse": ["WH-A", "WH-B"]
        }
        df = pd.DataFrame(data)
        
        filtered = filter_data(df, warehouses=[])
        assert len(filtered) == len(df)
    
    def test_filter_data_with_empty_carrier_list(self):
        data = {
            "order_date": ["2024-01-01", "2024-01-02"],
            "order_id": [1, 2],
            "carrier": ["承运商1", "承运商2"]
        }
        df = pd.DataFrame(data)
        
        filtered = filter_data(df, carriers=[])
        assert len(filtered) == len(df)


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
