import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch, MagicMock
from typing import Dict, Any, List

import pytest
from typer.testing import CliRunner

from src.cli import app
from src.config import Settings, get_settings, reload_settings
from src.errors import (
    ExitCode,
    MeridianOpsError,
    ErrorContext,
    ErrorHandler,
    raise_error,
    handle_and_exit,
)
from src.dry_run import (
    DryRunReporter,
    DryRunOperation,
    OperationType,
    RiskLevel,
    reset_dry_run_reporter,
    get_dry_run_reporter,
)
from src.importer import BatchImporter, ImportResult
from src.replayer import EventReplayer, ReplayResult, ReplayEvent
from src.validator import ConfigValidator, ValidationResult, ValidationIssue
from src.redactor import LogRedactor, RedactionResult, DEFAULT_REDACTION_PATTERNS


runner = CliRunner()


class TestConfig:
    def test_default_settings(self):
        reload_settings()
        settings = get_settings()
        assert settings.app_name == "MeridianOps CLI"
        assert settings.version == "0.1.0"
        assert settings.workspace == Path.cwd()
    
    def test_resolve_path_relative(self):
        settings = get_settings()
        result = settings.resolve_path("data/test.json")
        assert result == Path.cwd() / "data" / "test.json"
    
    def test_resolve_path_absolute(self):
        settings = get_settings()
        abs_path = Path("/tmp/test.json")
        result = settings.resolve_path(abs_path)
        assert result == abs_path
    
    def test_load_from_dict(self):
        data = {
            "log_level": "DEBUG",
            "batch_import": {
                "batch_size": 50,
            },
        }
        settings = Settings.load_from_dict(data)
        assert settings.log_level.value == "DEBUG"
        assert settings.batch_import.batch_size == 50


class TestErrors:
    def test_exit_code_values(self):
        assert ExitCode.SUCCESS == 0
        assert ExitCode.CONFIG_ERROR == 10
        assert ExitCode.INPUT_ERROR == 20
        assert ExitCode.VALIDATION_ERROR == 30
        assert ExitCode.PROCESSING_ERROR == 40
        assert ExitCode.RESOURCE_ERROR == 50
        assert ExitCode.UNKNOWN_ERROR == 99
    
    def test_meridian_ops_error(self):
        error = MeridianOpsError(
            code=ExitCode.FILE_NOT_FOUND,
            message="测试文件未找到",
            details={"file": "test.json"},
            suggestion="请检查文件路径",
        )
        assert error.code == ExitCode.FILE_NOT_FOUND
        assert "测试文件未找到" in str(error)
        assert error.exit_code() == 21
    
    def test_error_context_to_dict(self):
        ctx = ErrorContext(
            code=ExitCode.INPUT_ERROR,
            message="无效参数",
            details={"key": "value"},
            suggestion="检查参数",
            affected_files=["test.json"],
        )
        result = ctx.to_dict()
        assert result["code"] == 20
        assert result["message"] == "无效参数"
        assert result["details"] == {"key": "value"}
        assert result["suggestion"] == "检查参数"
        assert result["affected_files"] == ["test.json"]


class TestDryRun:
    def test_dry_run_operation(self):
        op = DryRunOperation(
            operation_type=OperationType.FILE_READ,
            description="读取文件",
            target="test.json",
            details={"size": 100},
            risk_level=RiskLevel.LOW,
        )
        assert op.operation_type == OperationType.FILE_READ
        assert op.description == "读取文件"
        assert op.target == "test.json"
        assert op.details == {"size": 100}
        assert op.risk_level == RiskLevel.LOW
    
    def test_dry_run_reporter_basic(self):
        reporter = DryRunReporter(enabled=True, output_format="text")
        reporter.start()
        
        reporter.record(
            operation_type=OperationType.FILE_WRITE,
            description="写入文件",
            target="output.json",
            risk_level=RiskLevel.MEDIUM,
        )
        
        reporter.stop()
        summary = reporter.get_summary()
        
        assert summary["total_operations"] == 1
        assert summary["by_operation_type"]["file_write"] == 1
        assert summary["by_risk_level"]["medium"] == 1
    
    def test_reset_dry_run_reporter(self):
        reset_dry_run_reporter()
        reporter1 = get_dry_run_reporter(enabled=True)
        reset_dry_run_reporter()
        reporter2 = get_dry_run_reporter(enabled=False)
        assert reporter1 is not reporter2


class TestImporter:
    def test_import_result(self):
        result = ImportResult()
        assert result.total == 0
        assert result.success == 0
        assert result.failed == 0
        assert result.errors == []
        assert result.imported_files == []
    
    def test_import_result_with_data(self):
        result = ImportResult(
            total=100,
            success=95,
            failed=5,
        )
        assert result.total == 100
        assert result.success == 95
        assert result.failed == 5


class TestReplayer:
    def test_replay_event(self):
        import datetime
        event = ReplayEvent(
            id="evt_001",
            type="user_created",
            timestamp=datetime.datetime(2024, 1, 1, 12, 0, 0),
            payload={"user_id": 123},
            delay_ms=100,
        )
        assert event.id == "evt_001"
        assert event.type == "user_created"
        assert event.payload == {"user_id": 123}
        assert event.delay_ms == 100
    
    def test_replay_event_to_dict(self):
        import datetime
        event = ReplayEvent(
            id="evt_001",
            type="test",
            timestamp=datetime.datetime(2024, 1, 1),
        )
        data = event.to_dict()
        assert data["id"] == "evt_001"
        assert data["type"] == "test"
        assert "timestamp" in data
    
    def test_replay_result(self):
        result = ReplayResult()
        assert result.total_events == 0
        assert result.replayed_events == 0
        assert result.skipped_events == 0
        assert result.failed_events == 0


class TestValidator:
    def test_validation_issue(self):
        issue = ValidationIssue(
            severity="error",
            field="username",
            message="字段不能为空",
            rule="required",
        )
        assert issue.severity == "error"
        assert issue.field == "username"
        assert issue.message == "字段不能为空"
        assert issue.rule == "required"
    
    def test_validation_issue_to_dict(self):
        issue = ValidationIssue(
            severity="warning",
            field="email",
            message="格式可能无效",
            rule="format",
            actual_value="test",
            expected_value="email格式",
        )
        data = issue.to_dict()
        assert data["severity"] == "warning"
        assert data["field"] == "email"
        assert data["actual_value"] == "test"
        assert data["expected_value"] == "email格式"
    
    def test_validation_result_default(self):
        result = ValidationResult()
        assert result.valid is True
        assert result.total_checks == 0
        assert result.passed_checks == 0
        assert result.failed_checks == 0
        assert result.warnings == 0
    
    def test_validation_result_add_issue(self):
        result = ValidationResult()
        issue = ValidationIssue(
            severity="error",
            field="test",
            message="测试错误",
            rule="test",
        )
        result.add_issue(issue)
        
        assert result.valid is False
        assert result.total_checks == 1
        assert result.failed_checks == 1
        assert len(result.issues) == 1
    
    def test_validation_result_add_warning(self):
        result = ValidationResult()
        issue = ValidationIssue(
            severity="warning",
            field="test",
            message="测试警告",
            rule="test",
        )
        result.add_issue(issue)
        
        assert result.valid is True
        assert result.total_checks == 1
        assert result.warnings == 1
        assert result.passed_checks == 1
    
    def test_validator_builtin_rules_exist(self):
        validator = ConfigValidator()
        assert "required" in validator.BUILTIN_RULES
        assert "type" in validator.BUILTIN_RULES
        assert "format" in validator.BUILTIN_RULES
    
    def test_validator_format_patterns_exist(self):
        validator = ConfigValidator()
        assert "email" in validator.FORMAT_PATTERNS
        assert "uuid" in validator.FORMAT_PATTERNS
        assert "date" in validator.FORMAT_PATTERNS


class TestRedactor:
    def test_default_patterns_exist(self):
        assert "email" in DEFAULT_REDACTION_PATTERNS
        assert "phone" in DEFAULT_REDACTION_PATTERNS
        assert "credit_card" in DEFAULT_REDACTION_PATTERNS
        assert "api_key" in DEFAULT_REDACTION_PATTERNS
        assert "token" in DEFAULT_REDACTION_PATTERNS
        assert "password" in DEFAULT_REDACTION_PATTERNS
    
    def test_redaction_result(self):
        result = RedactionResult()
        assert result.total_redactions == 0
        assert result.stats == {}
        assert result.processed_files == []
        assert result.output_files == []
    
    def test_redaction_result_add_stat(self):
        result = RedactionResult()
        result.add_stat("email", "test.json:line 1")
        
        assert result.total_redactions == 1
        assert "email" in result.stats
        assert result.stats["email"].count == 1
        assert result.stats["email"].locations == ["test.json:line 1"]
    
    def test_redact_email(self):
        redactor = LogRedactor()
        text = "Contact me at user@example.com for more info"
        result = redactor.redact_text(text)
        
        assert redactor.mask in result["redacted_text"]
        assert "user@example.com" not in result["redacted_text"]
        assert result["stats"].total_redactions >= 1
    
    def test_redact_json_data(self):
        redactor = LogRedactor()
        data = {
            "user": {
                "email": "test@example.com",
                "api_key": "secret_key_123",
            }
        }
        result = redactor.redact_json(data)
        
        redacted = result["redacted_data"]
        assert redacted["user"]["email"] != "test@example.com"
        assert redacted["user"]["api_key"] != "secret_key_123"
    
    def test_preserved_fields(self):
        redactor = LogRedactor(preserved_fields=["email"])
        data = {
            "email": "test@example.com",
            "token": "jwt_token_here",
        }
        result = redactor.redact_json(data)
        
        assert result["redacted_data"]["email"] == "test@example.com"
        assert result["redacted_data"]["token"] != "jwt_token_here"


class TestCLI:
    def test_app_exists(self):
        assert app is not None
    
    def test_version_command(self):
        result = runner.invoke(app, ["version"])
        assert result.exit_code == 0
        assert "MeridianOps CLI" in result.output
    
    def test_examples_command(self):
        result = runner.invoke(app, ["examples"])
        assert result.exit_code == 0
        assert "批量导入" in result.output
        assert "事件回放" in result.output
        assert "配置校验" in result.output
        assert "日志脱敏" in result.output
    
    def test_help_command(self):
        result = runner.invoke(app, ["--help"])
        assert result.exit_code == 0
        assert "import" in result.output
        assert "replay" in result.output
        assert "validate" in result.output
        assert "redact" in result.output
    
    def test_import_file_not_found(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            nonexistent = Path(tmpdir) / "nonexistent.json"
            result = runner.invoke(app, ["import", str(nonexistent)])
            assert result.exit_code != 0
    
    def test_dry_run_flag(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            data_file = Path(tmpdir) / "data.json"
            data_file.write_text(json.dumps([{"name": "test"}]))
            
            result = runner.invoke(app, ["--dry-run", "import", str(data_file)])
            assert result.exit_code == 0
            assert "Dry-Run" in result.output
    
    def test_no_color_flag(self):
        result = runner.invoke(app, ["--no-color", "version"])
        assert result.exit_code == 0
    
    def test_output_format_json(self):
        result = runner.invoke(app, ["--output-format", "json", "version"])
        assert result.exit_code == 0
    
    def test_import_help(self):
        result = runner.invoke(app, ["import", "--help"])
        assert result.exit_code == 0
        assert "batch-size" in result.output
        assert "recursive" in result.output
    
    def test_replay_help(self):
        result = runner.invoke(app, ["replay", "--help"])
        assert result.exit_code == 0
        assert "speed" in result.output
        assert "continue-on-error" in result.output
    
    def test_validate_help(self):
        result = runner.invoke(app, ["validate", "--help"])
        assert result.exit_code == 0
        assert "schema" in result.output
        assert "strict" in result.output
    
    def test_redact_help(self):
        result = runner.invoke(app, ["redact", "--help"])
        assert result.exit_code == 0
        assert "output" in result.output
        assert "preserve" in result.output
        assert "mask" in result.output


class TestIntegration:
    def test_import_json_file(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            data_file = Path(tmpdir) / "users.json"
            test_data = [
                {"id": 1, "name": "User 1"},
                {"id": 2, "name": "User 2"},
                {"id": 3, "name": "User 3"},
            ]
            data_file.write_text(json.dumps(test_data))
            
            importer = BatchImporter()
            result = importer.import_file(data_file)
            
            assert result.total == 3
            assert result.success == 3
            assert result.failed == 0
    
    def test_import_csv_file(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            data_file = Path(tmpdir) / "users.csv"
            csv_content = "id,name,email\n1,Alice,alice@test.com\n2,Bob,bob@test.com"
            data_file.write_text(csv_content)
            
            importer = BatchImporter()
            result = importer.import_file(data_file)
            
            assert result.total == 2
            assert result.success == 2
    
    def test_replay_jsonl_file(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            events_file = Path(tmpdir) / "events.jsonl"
            events_file.write_text(
                '{"id": "1", "type": "user_created", "timestamp": "2024-01-01T12:00:00"}\n'
                '{"id": "2", "type": "user_updated", "timestamp": "2024-01-01T12:01:00"}\n'
            )
            
            replayer = EventReplayer()
            result = replayer.replay_file(events_file)
            
            assert result.total_events == 2
            assert result.replayed_events == 2
    
    def test_validation_with_schema(self):
        validator = ConfigValidator()
        
        schema = {
            "properties": {
                "name": {"type": "string", "min_length": 2},
                "age": {"type": "number", "min": 0, "max": 120},
                "email": {"type": "string", "format": "email"},
            },
            "required": ["name"],
        }
        
        valid_data = {"name": "John", "age": 30, "email": "john@example.com"}
        result = validator.validate_data(valid_data, schema)
        
        assert result.valid is True
    
    def test_validation_invalid_email(self):
        validator = ConfigValidator()
        
        schema = {
            "properties": {
                "email": {"type": "string", "format": "email"},
            },
        }
        
        invalid_data = {"email": "not-an-email"}
        result = validator.validate_data(invalid_data, schema)
        
        assert result.valid is False
        assert len(result.issues) > 0
    
    def test_redact_text_file(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            log_file = Path(tmpdir) / "app.log"
            log_content = (
                "2024-01-01 12:00:00 User logged in: user@example.com\n"
                "2024-01-01 12:01:00 API call with token: abc123xyz\n"
            )
            log_file.write_text(log_content)
            
            redactor = LogRedactor()
            result = redactor.redact_file(log_file)
            
            assert result.total_redactions >= 1
            
            output_file = Path(tmpdir) / "app_redacted.log"
            assert output_file.exists()
            output_content = output_file.read_text()
            
            assert "user@example.com" not in output_content
            assert "abc123xyz" not in output_content
    
    def test_config_file_handling(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            original_cwd = Path.cwd()
            try:
                os.chdir(tmpdir)
                
                config_file = Path(tmpdir) / "meridian.toml"
                config_content = """
[batch_import]
batch_size = 200

[replay]
default_speed = 2.0

[redaction]
default_mask = "[REDACTED]"
"""
                config_file.write_text(config_content)
                
                reload_settings()
                settings = get_settings()
                
                assert settings.batch_import.batch_size == 200
                assert settings.replay.default_speed == 2.0
                assert settings.redaction.default_mask == "[REDACTED]"
            finally:
                os.chdir(original_cwd)
                reload_settings()


class TestBugFixes:
    def test_import_jsonl_file(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            data_file = Path(tmpdir) / "data.jsonl"
            data_file.write_text(
                '{"id": 1, "name": "User 1"}\n'
                '{"id": 2, "name": "User 2"}\n'
                '{"id": 3, "name": "User 3"}\n'
            )
            
            importer = BatchImporter()
            result = importer.import_file(data_file)
            
            assert result.total == 3
            assert result.success == 3
            assert result.failed == 0
    
    def test_import_jsonl_bad_line_raises_error(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            data_file = Path(tmpdir) / "data.jsonl"
            data_file.write_text(
                '{"id": 1, "name": "User 1"}\n'
                'this is not valid json\n'
                '{"id": 3, "name": "User 3"}\n'
            )
            
            importer = BatchImporter()
            with pytest.raises(MeridianOpsError) as exc_info:
                importer.import_file(data_file)
            
            assert exc_info.value.code == ExitCode.INVALID_FILE_FORMAT
            assert "行 2" in str(exc_info.value) or "line 2" in str(exc_info.value).lower()
    
    def test_replay_jsonl_bad_line_raises_error(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            events_file = Path(tmpdir) / "events.jsonl"
            events_file.write_text(
                '{"id": "1", "type": "user_created", "timestamp": "2024-01-01T12:00:00"}\n'
                'invalid json line\n'
                '{"id": "2", "type": "user_updated", "timestamp": "2024-01-01T12:01:00"}\n'
            )
            
            replayer = EventReplayer()
            with pytest.raises(MeridianOpsError) as exc_info:
                replayer.replay_file(events_file)
            
            assert exc_info.value.code == ExitCode.INVALID_FILE_FORMAT
    
    def test_replay_continue_on_error_records_failures(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            events_file = Path(tmpdir) / "events.jsonl"
            events_file.write_text(
                '{"id": "1", "type": "user_created", "timestamp": "2024-01-01T12:00:00"}\n'
                '{"id": "2", "type": "test", "timestamp": "not-a-date"}\n'
                '{"id": "3", "type": "user_updated", "timestamp": "2024-01-01T12:01:00"}\n'
            )
            
            replayer = EventReplayer()
            replayer.config.continue_on_error = True
            
            result = replayer.replay_file(events_file)
            
            assert result.total_events == 3
            assert result.replayed_events >= 1
            assert len(result.errors) > 0
    
    def test_redactor_dry_run_does_not_create_output_dir(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            input_dir = Path(tmpdir) / "input"
            input_dir.mkdir()
            
            log_file = input_dir / "app.log"
            log_file.write_text("Contact: user@example.com")
            
            output_dir = Path(tmpdir) / "output"
            
            redactor = LogRedactor(dry_run=True)
            result = redactor.redact_directory(input_dir, output_dir=output_dir)
            
            assert result.total_redactions >= 1
            assert not output_dir.exists()
    
    def test_redactor_normal_run_creates_output_dir(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            input_dir = Path(tmpdir) / "input"
            input_dir.mkdir()
            
            log_file = input_dir / "app.log"
            log_file.write_text("Contact: user@example.com")
            
            output_dir = Path(tmpdir) / "output"
            
            redactor = LogRedactor(dry_run=False)
            result = redactor.redact_directory(input_dir, output_dir=output_dir)
            
            assert result.total_redactions >= 1
            assert output_dir.exists()
