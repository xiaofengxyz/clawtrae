import pandas as pd
from pathlib import Path
from app import (
    summarize_kpis,
    load_events,
    DataLoadError,
    aggregate_by_day_utc,
    aggregate_by_day_local,
    process_timestamps
)
from config import Config, ConfigError


def test_summarize_kpis_counts_rows():
    assert summarize_kpis(pd.DataFrame([{"late": False}]))["rows"] == 1


def test_load_events_file_not_found():
    try:
        load_events(Path("nonexistent_file.csv"))
        assert False, "Expected DataLoadError was not raised"
    except DataLoadError as e:
        assert "File not found" in str(e)


def test_load_events_empty_file(tmp_path):
    empty_file = tmp_path / "empty.csv"
    empty_file.write_text("")
    try:
        load_events(empty_file)
        assert False, "Expected DataLoadError was not raised"
    except DataLoadError as e:
        assert "File is empty" in str(e)


def test_process_timestamps():
    df = pd.DataFrame({
        "timestamp": ["2025-05-06T23:30:00Z", "2025-05-07T00:30:00Z"],
        "order_id": [1, 2]
    })
    result = process_timestamps(df)
    assert result["timestamp"].dt.tz is not None
    assert result["timestamp"].dt.tz.zone == "UTC"


def test_aggregate_by_day_utc():
    df = pd.DataFrame({
        "timestamp": [
            "2025-05-06T23:30:00Z",
            "2025-05-07T00:30:00Z",
            "2025-05-07T12:00:00Z",
            "2025-05-07T23:45:00Z",
            "2025-05-08T01:15:00Z"
        ],
        "late": [False, True, False, False, True],
        "order_id": [1001, 1002, 1003, 1004, 1005],
        "amount": [29.99, 45.50, 12.75, 89.99, 56.00]
    })
    agg = aggregate_by_day_utc(df)
    assert len(agg) == 3
    dates = agg["date_utc"].tolist()
    assert str(dates[0]) == "2025-05-06"
    assert str(dates[1]) == "2025-05-07"
    assert str(dates[2]) == "2025-05-08"
    assert agg["total_orders"].tolist() == [1, 3, 1]


def test_aggregate_by_day_local_with_tz():
    df = pd.DataFrame({
        "timestamp": [
            "2025-05-06T23:30:00Z",
            "2025-05-07T00:30:00Z",
            "2025-05-07T12:00:00Z",
            "2025-05-07T23:45:00Z",
            "2025-05-08T01:15:00Z"
        ],
        "late": [False, True, False, False, True],
        "order_id": [1001, 1002, 1003, 1004, 1005],
        "amount": [29.99, 45.50, 12.75, 89.99, 56.00]
    })
    agg = aggregate_by_day_local(df, tz="Asia/Shanghai")
    assert len(agg) == 3
    dates = agg["date_local"].tolist()
    assert str(dates[0]) == "2025-05-07"
    assert agg["total_orders"].iloc[0] == 2


def test_config_validation_nonexistent_path():
    config = Config()
    config.data_dir = "/nonexistent/path"
    try:
        config.validate_data_path()
        assert False, "Expected ConfigError was not raised"
    except ConfigError as e:
        assert "Data directory does not exist" in str(e)


def test_summarize_kpis_with_timestamps():
    df = pd.DataFrame({
        "timestamp": ["2025-05-06T23:30:00Z", "2025-05-07T00:30:00Z"],
        "late": [False, True],
        "order_id": [1001, 1002],
        "amount": [29.99, 45.50]
    })
    result = summarize_kpis(df)
    assert "time_range" in result
    assert "aggregation_utc" in result
    assert "aggregation_local" in result
