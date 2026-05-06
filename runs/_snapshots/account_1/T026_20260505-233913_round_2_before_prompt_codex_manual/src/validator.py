import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Pattern, Set, Union

from .config import get_settings, ValidationConfig
from .errors import (
    ExitCode,
    MeridianOpsError,
    raise_error,
)
from .dry_run import (
    DryRunReporter,
    OperationType,
    RiskLevel,
)


@dataclass
class ValidationIssue:
    severity: str
    field: str
    message: str
    rule: str
    actual_value: Any = None
    expected_value: Any = None
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "severity": self.severity,
            "field": self.field,
            "message": self.message,
            "rule": self.rule,
            "actual_value": self.actual_value,
            "expected_value": self.expected_value,
        }


@dataclass
class ValidationResult:
    valid: bool = True
    issues: List[ValidationIssue] = None
    checked_fields: List[str] = None
    total_checks: int = 0
    passed_checks: int = 0
    failed_checks: int = 0
    warnings: int = 0
    
    def __post_init__(self):
        if self.issues is None:
            self.issues = []
        if self.checked_fields is None:
            self.checked_fields = []
    
    def add_issue(self, issue: ValidationIssue) -> None:
        self.issues.append(issue)
        self.total_checks += 1
        if issue.severity == "error":
            self.failed_checks += 1
            self.valid = False
        elif issue.severity == "warning":
            self.warnings += 1
            self.passed_checks += 1
        else:
            self.passed_checks += 1
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "valid": self.valid,
            "total_checks": self.total_checks,
            "passed_checks": self.passed_checks,
            "failed_checks": self.failed_checks,
            "warnings": self.warnings,
            "checked_fields": self.checked_fields,
            "issues": [i.to_dict() for i in self.issues],
        }


class ConfigValidator:
    BUILTIN_RULES = {
        "required": "字段必须存在且非空",
        "string": "值必须是字符串",
        "number": "值必须是数字",
        "boolean": "值必须是布尔值",
        "array": "值必须是数组",
        "object": "值必须是对象",
        "min_length": "字符串最小长度",
        "max_length": "字符串最大长度",
        "min": "数值最小值",
        "max": "数值最大值",
        "pattern": "字符串必须匹配正则表达式",
        "enum": "值必须在允许的枚举列表中",
        "format": "值必须符合指定格式",
    }
    
    FORMAT_PATTERNS: Dict[str, Pattern] = {
        "email": re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$"),
        "url": re.compile(r"^https?://[^\s/$.?#].[^\s]*$"),
        "uuid": re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I),
        "ipv4": re.compile(r"^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$"),
        "date": re.compile(r"^\d{4}-\d{2}-\d{2}$"),
        "datetime": re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}:\d{2}|Z)?$"),
    }
    
    def __init__(
        self,
        config: Optional[ValidationConfig] = None,
        schema: Optional[Dict[str, Any]] = None,
        dry_run: bool = False,
        dry_run_reporter: Optional[DryRunReporter] = None,
    ):
        self.settings = get_settings()
        self.config = config or self.settings.validation
        self.schema = schema
        self.dry_run = dry_run
        self.dry_run_reporter = dry_run_reporter
    
    def _get_nested_value(self, data: Dict[str, Any], field_path: str) -> Any:
        parts = field_path.split(".")
        value = data
        for part in parts:
            if isinstance(value, dict) and part in value:
                value = value[part]
            else:
                return None
        return value
    
    def _rule_required(
        self, value: Any, rule_value: Any, field: str
    ) -> Optional[ValidationIssue]:
        is_empty = value is None or (isinstance(value, str) and value.strip() == "")
        if is_empty and rule_value:
            return ValidationIssue(
                severity="error",
                field=field,
                message=f"字段 '{field}' 是必需的",
                rule="required",
                actual_value=value,
                expected_value="非空值",
            )
        return None
    
    def _rule_type(
        self, value: Any, rule_value: str, field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        type_map = {
            "string": str,
            "number": (int, float),
            "boolean": bool,
            "array": list,
            "object": dict,
            "integer": int,
        }
        
        expected_type = type_map.get(rule_value.lower())
        if expected_type is None:
            return ValidationIssue(
                severity="warning",
                field=field,
                message=f"未知的类型约束: {rule_value}",
                rule="type",
                actual_value=rule_value,
            )
        
        if not isinstance(value, expected_type):
            return ValidationIssue(
                severity="error",
                field=field,
                message=f"字段 '{field}' 类型不匹配",
                rule="type",
                actual_value=type(value).__name__,
                expected_value=rule_value,
            )
        return None
    
    def _rule_min_length(
        self, value: Any, rule_value: int, field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        if hasattr(value, "__len__"):
            if len(value) < rule_value:
                return ValidationIssue(
                    severity="error",
                    field=field,
                    message=f"字段 '{field}' 长度小于最小值",
                    rule="min_length",
                    actual_value=len(value),
                    expected_value=rule_value,
                )
        return None
    
    def _rule_max_length(
        self, value: Any, rule_value: int, field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        if hasattr(value, "__len__"):
            if len(value) > rule_value:
                return ValidationIssue(
                    severity="error",
                    field=field,
                    message=f"字段 '{field}' 长度超过最大值",
                    rule="max_length",
                    actual_value=len(value),
                    expected_value=rule_value,
                )
        return None
    
    def _rule_min(
        self, value: Any, rule_value: Union[int, float], field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        if isinstance(value, (int, float)):
            if value < rule_value:
                return ValidationIssue(
                    severity="error",
                    field=field,
                    message=f"字段 '{field}' 值小于最小值",
                    rule="min",
                    actual_value=value,
                    expected_value=rule_value,
                )
        return None
    
    def _rule_max(
        self, value: Any, rule_value: Union[int, float], field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        if isinstance(value, (int, float)):
            if value > rule_value:
                return ValidationIssue(
                    severity="error",
                    field=field,
                    message=f"字段 '{field}' 值超过最大值",
                    rule="max",
                    actual_value=value,
                    expected_value=rule_value,
                )
        return None
    
    def _rule_pattern(
        self, value: Any, rule_value: str, field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        if isinstance(value, str):
            try:
                pattern = re.compile(rule_value)
                if not pattern.match(value):
                    return ValidationIssue(
                        severity="error",
                        field=field,
                        message=f"字段 '{field}' 不匹配正则表达式",
                        rule="pattern",
                        actual_value=value,
                        expected_value=rule_value,
                    )
            except re.error:
                return ValidationIssue(
                    severity="warning",
                    field=field,
                    message=f"无效的正则表达式: {rule_value}",
                    rule="pattern",
                    actual_value=rule_value,
                )
        return None
    
    def _rule_enum(
        self, value: Any, rule_value: List[Any], field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        if value not in rule_value:
            return ValidationIssue(
                severity="error",
                field=field,
                message=f"字段 '{field}' 值不在允许的枚举列表中",
                rule="enum",
                actual_value=value,
                expected_value=rule_value,
            )
        return None
    
    def _rule_format(
        self, value: Any, rule_value: str, field: str
    ) -> Optional[ValidationIssue]:
        if value is None:
            return None
        
        if not isinstance(value, str):
            return None
        
        pattern = self.FORMAT_PATTERNS.get(rule_value.lower())
        if pattern is None:
            return ValidationIssue(
                severity="warning",
                field=field,
                message=f"未知的格式: {rule_value}",
                rule="format",
                actual_value=rule_value,
            )
        
        if not pattern.match(value):
            return ValidationIssue(
                severity="error",
                field=field,
                message=f"字段 '{field}' 格式不正确",
                rule="format",
                actual_value=value,
                expected_value=f"{rule_value} 格式",
            )
        return None
    
    def _validate_field(
        self, value: Any, rules: Dict[str, Any], field: str
    ) -> List[ValidationIssue]:
        issues: List[ValidationIssue] = []
        
        rule_handlers = {
            "required": self._rule_required,
            "type": self._rule_type,
            "min_length": self._rule_min_length,
            "max_length": self._rule_max_length,
            "min": self._rule_min,
            "max": self._rule_max,
            "pattern": self._rule_pattern,
            "regex": self._rule_pattern,
            "enum": self._rule_enum,
            "format": self._rule_format,
        }
        
        for rule_name, rule_value in rules.items():
            handler = rule_handlers.get(rule_name)
            if handler:
                issue = handler(value, rule_value, field)
                if issue:
                    issues.append(issue)
        
        return issues
    
    def validate_data(
        self, data: Dict[str, Any], schema: Optional[Dict[str, Any]] = None
    ) -> ValidationResult:
        use_schema = schema or self.schema
        
        if self.dry_run and self.dry_run_reporter:
            self.dry_run_reporter.record(
                operation_type=OperationType.VALIDATION,
                description="配置校验",
                target="validation",
                details={
                    "schema_provided": use_schema is not None,
                    "strict_mode": self.config.strict_mode,
                },
                risk_level=RiskLevel.LOW,
            )
        
        result = ValidationResult()
        
        if use_schema is None:
            return result
        
        fields_schema = use_schema.get("properties", {})
        required_fields = set(use_schema.get("required", []))
        
        for field, rules in fields_schema.items():
            result.checked_fields.append(field)
            
            value = self._get_nested_value(data, field)
            
            if field in required_fields and value is None:
                issue = ValidationIssue(
                    severity="error",
                    field=field,
                    message=f"必需字段 '{field}' 不存在",
                    rule="required",
                    actual_value=None,
                    expected_value="字段存在",
                )
                result.add_issue(issue)
                continue
            
            if value is not None:
                for issue in self._validate_field(value, rules, field):
                    result.add_issue(issue)
        
        return result
    
    def validate_file(
        self,
        file_path: Union[str, Path],
        schema_path: Optional[Union[str, Path]] = None,
    ) -> ValidationResult:
        path = self.settings.resolve_path(file_path)
        
        if not path.exists():
            raise_error(
                code=ExitCode.FILE_NOT_FOUND,
                message=f"校验文件不存在: {path}",
                affected_files=[str(path)],
            )
        
        schema = self.schema
        if schema_path:
            schema_path_resolved = self.settings.resolve_path(schema_path)
            schema = self._load_schema(schema_path_resolved)
        
        try:
            with open(path, "r", encoding="utf-8") as f:
                if path.suffix.lower() == ".json":
                    data = json.load(f)
                elif path.suffix.lower() in [".yaml", ".yml"]:
                    try:
                        import yaml
                        data = yaml.safe_load(f) or {}
                    except ImportError:
                        raise_error(
                            code=ExitCode.CONFIG_ERROR,
                            message="YAML 支持需要安装 pyyaml",
                            suggestion="运行: pip install pyyaml",
                        )
                else:
                    raise_error(
                        code=ExitCode.INVALID_FILE_FORMAT,
                        message=f"不支持的校验文件格式: {path.suffix}",
                        affected_files=[str(path)],
                    )
        except json.JSONDecodeError as e:
            raise_error(
                code=ExitCode.INVALID_FILE_FORMAT,
                message=f"JSON 解析错误: {e}",
                details={"file": str(path)},
                affected_files=[str(path)],
                original_exception=e,
            )
        except Exception as e:
            raise_error(
                code=ExitCode.VALIDATION_ERROR,
                message=f"读取校验文件失败: {e}",
                details={"file": str(path)},
                affected_files=[str(path)],
                original_exception=e,
            )
        
        return self.validate_data(data, schema)
    
    def _load_schema(self, schema_path: Path) -> Dict[str, Any]:
        if not schema_path.exists():
            raise_error(
                code=ExitCode.FILE_NOT_FOUND,
                message=f"Schema 文件不存在: {schema_path}",
                affected_files=[str(schema_path)],
            )
        
        try:
            with open(schema_path, "r", encoding="utf-8") as f:
                if schema_path.suffix.lower() == ".json":
                    return json.load(f)
                elif schema_path.suffix.lower() in [".yaml", ".yml"]:
                    try:
                        import yaml
                        return yaml.safe_load(f) or {}
                    except ImportError:
                        raise_error(
                            code=ExitCode.CONFIG_ERROR,
                            message="YAML 支持需要安装 pyyaml",
                            suggestion="运行: pip install pyyaml",
                        )
                else:
                    raise_error(
                        code=ExitCode.INVALID_FILE_FORMAT,
                        message=f"不支持的 Schema 格式: {schema_path.suffix}",
                        affected_files=[str(schema_path)],
                    )
        except json.JSONDecodeError as e:
            raise_error(
                code=ExitCode.INVALID_FILE_FORMAT,
                message=f"Schema JSON 解析错误: {e}",
                details={"file": str(schema_path)},
                affected_files=[str(schema_path)],
                original_exception=e,
            )
        except Exception as e:
            raise_error(
                code=ExitCode.VALIDATION_ERROR,
                message=f"读取 Schema 失败: {e}",
                details={"file": str(schema_path)},
                affected_files=[str(schema_path)],
                original_exception=e,
            )
