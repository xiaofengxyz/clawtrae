import pytest
import json
import tempfile
from pathlib import Path
from src.cli import app, validate_event_file, filter_events_by_time, Event, ReplayResult, ExitCode
from typer.testing import CliRunner
import datetime

runner = CliRunner()


def test_cli_app_exists():
    assert app is not None


def test_validate_command_help():
    result = runner.invoke(app, ["validate", "--help"])
    assert result.exit_code == 0
    assert "validate" in result.output


def test_replay_command_help():
    result = runner.invoke(app, ["replay", "--help"])
    assert result.exit_code == 0
    assert "replay" in result.output


def test_validate_valid_event_file():
    sample_events = [
        {
            "event_id": "test_001",
            "event_type": "test_event",
            "timestamp": "2024-05-01T00:00:00Z",
            "data": {"key": "value"}
        }
    ]
    
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(sample_events, f)
        temp_path = f.name
    
    try:
        result = runner.invoke(app, ["validate", temp_path])
        assert result.exit_code == 0
        assert "事件文件校验通过" in result.output
    finally:
        Path(temp_path).unlink()


def test_validate_missing_file():
    result = runner.invoke(app, ["validate", "nonexistent_file.json"])
    assert result.exit_code == ExitCode.FILE_NOT_FOUND


def test_validate_invalid_json():
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        f.write("invalid json content")
        temp_path = f.name
    
    try:
        result = runner.invoke(app, ["validate", temp_path])
        assert result.exit_code == ExitCode.INVALID_EVENT_FILE
    finally:
        Path(temp_path).unlink()


def test_validate_missing_fields():
    invalid_events = [{"event_id": "test_001"}]
    
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(invalid_events, f)
        temp_path = f.name
    
    try:
        result = runner.invoke(app, ["validate", temp_path])
        assert result.exit_code == ExitCode.INVALID_EVENT_FILE
    finally:
        Path(temp_path).unlink()


def test_filter_events_by_time():
    events = [
        Event("evt1", "type1", datetime.datetime(2024, 5, 1, tzinfo=datetime.timezone.utc), {}),
        Event("evt2", "type2", datetime.datetime(2024, 5, 2, tzinfo=datetime.timezone.utc), {}),
        Event("evt3", "type3", datetime.datetime(2024, 5, 3, tzinfo=datetime.timezone.utc), {})
    ]
    
    filtered = filter_events_by_time(events, "2024-05-02T00:00:00Z", None)
    assert len(filtered) == 2
    assert [e.event_id for e in filtered] == ["evt2", "evt3"]


def test_replay_dry_run():
    sample_events = [
        {
            "event_id": "test_001",
            "event_type": "test_event",
            "timestamp": "2024-05-01T00:00:00Z",
            "data": {"key": "value"}
        },
        {
            "event_id": "test_002",
            "event_type": "test_event2",
            "timestamp": "2024-05-01T01:00:00Z",
            "data": {"key": "value2"}
        }
    ]
    
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(sample_events, f)
        temp_path = f.name
    
    try:
        result = runner.invoke(app, ["replay", temp_path, "--dry-run"])
        assert result.exit_code == 0
        assert "Dry-Run" in result.output
        assert "回放汇总报告" in result.output
    finally:
        Path(temp_path).unlink()


def test_replay_with_time_range():
    sample_events = [
        {
            "event_id": "test_001",
            "event_type": "test_event",
            "timestamp": "2024-05-01T00:00:00Z",
            "data": {}
        },
        {
            "event_id": "test_002",
            "event_type": "test_event",
            "timestamp": "2024-05-03T00:00:00Z",
            "data": {}
        }
    ]

    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(sample_events, f)
        temp_path = f.name

    try:
        result = runner.invoke(app, [
            "replay", temp_path, "--start", "2024-05-02T00:00:00Z", "--end", "2024-05-04T00:00:00Z"
        ])
        assert result.exit_code == 0
        assert "筛选后事件数: 1" in result.output
    finally:
        Path(temp_path).unlink()


def test_filter_events_includes_end_time():
    """测试时间范围是否包含结束时间点的事件"""
    events = [
        Event("evt_before", "type1", datetime.datetime(2024, 5, 1, 11, 59, 59, tzinfo=datetime.timezone.utc), {}),
        Event("evt_exact", "type1", datetime.datetime(2024, 5, 1, 12, 0, 0, tzinfo=datetime.timezone.utc), {}),
        Event("evt_after", "type1", datetime.datetime(2024, 5, 1, 12, 0, 1, tzinfo=datetime.timezone.utc), {})
    ]
    
    filtered = filter_events_by_time(events, None, "2024-05-01T12:00:00Z")
    assert len(filtered) == 2
    assert [e.event_id for e in filtered] == ["evt_before", "evt_exact"]


def test_dry_run_counts_failures_correctly():
    """测试 dry-run 模式下失败事件是否正确计数"""
    sample_events = [
        {
            "event_id": "success_001",
            "event_type": "success_event",
            "timestamp": "2024-05-01T00:00:00Z",
            "data": {"should_fail": False}
        },
        {
            "event_id": "fail_001",
            "event_type": "fail_event",
            "timestamp": "2024-05-01T00:01:00Z",
            "data": {"should_fail": True}
        }
    ]

    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(sample_events, f)
        temp_path = f.name

    try:
        result = runner.invoke(app, ["replay", temp_path, "--dry-run"])
        assert result.exit_code == 4  # PROCESSING_ERROR 因为有失败事件
        assert "成功: 1" in result.output
        assert "失败: 1" in result.output
    finally:
        Path(temp_path).unlink()

