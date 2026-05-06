import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterator, List, Match, Optional, Pattern, Set, Union

from .config import get_settings, RedactionConfig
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


DEFAULT_REDACTION_PATTERNS = {
    "email": r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}",
    "phone": r"\+?[\d\s-]{8,20}",
    "credit_card": r"\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b",
    "ssn": r"\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b",
    "ip_address": r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b",
    "uuid": r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}",
    "api_key": r"(?i)(api[_-]?key|apikey|secret[_-]?key)\s*[:=]\s*['\"]?[a-zA-Z0-9_-]+['\"]?",
    "token": r"(?i)(token|auth[_-]?token|access[_-]?token|jwt)\s*[:=]\s*['\"]?[a-zA-Z0-9._-]+['\"]?",
    "password": r"(?i)(password|pwd|passwd)\s*[:=]\s*['\"]?[^\s,;'\"}]+['\"]?",
}


@dataclass
class RedactionStat:
    pattern_name: str
    count: int = 0
    locations: List[str] = field(default_factory=list)


@dataclass
class RedactionResult:
    total_redactions: int = 0
    stats: Dict[str, RedactionStat] = field(default_factory=dict)
    processed_files: List[str] = None
    output_files: List[str] = None
    errors: List[Dict[str, Any]] = None
    
    def __post_init__(self):
        if self.processed_files is None:
            self.processed_files = []
        if self.output_files is None:
            self.output_files = []
        if self.errors is None:
            self.errors = []
    
    def add_stat(self, pattern_name: str, location: str) -> None:
        if pattern_name not in self.stats:
            self.stats[pattern_name] = RedactionStat(pattern_name=pattern_name)
        self.stats[pattern_name].count += 1
        self.stats[pattern_name].locations.append(location)
        self.total_redactions += 1
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "total_redactions": self.total_redactions,
            "stats": {
                name: {"count": stat.count, "locations": stat.locations}
                for name, stat in self.stats.items()
            },
            "processed_files": self.processed_files,
            "output_files": self.output_files,
            "errors": self.errors,
        }


class LogRedactor:
    def __init__(
        self,
        config: Optional[RedactionConfig] = None,
        custom_patterns: Optional[Dict[str, str]] = None,
        preserved_fields: Optional[List[str]] = None,
        dry_run: bool = False,
        dry_run_reporter: Optional[DryRunReporter] = None,
    ):
        self.settings = get_settings()
        self.config = config or self.settings.redaction
        self.dry_run = dry_run
        self.dry_run_reporter = dry_run_reporter
        
        self.patterns: Dict[str, Pattern] = {}
        
        combined_patterns = dict(DEFAULT_REDACTION_PATTERNS)
        if custom_patterns:
            combined_patterns.update(custom_patterns)
        if self.config.patterns:
            combined_patterns.update(self.config.patterns)
        
        for name, pattern in combined_patterns.items():
            try:
                self.patterns[name] = re.compile(pattern)
            except re.error:
                pass
        
        self.preserved_fields: Set[str] = set()
        if preserved_fields:
            self.preserved_fields.update(preserved_fields)
        if self.config.preserved_fields:
            self.preserved_fields.update(self.config.preserved_fields)
        
        self.mask = self.config.default_mask
    
    def _redact_value(self, value: Any, context: str = "") -> Dict[str, Any]:
        result = {
            "value": value,
            "redactions": [],
        }
        
        if value is None:
            return result
        
        if isinstance(value, str):
            original_value = value
            for pattern_name, pattern in self.patterns.items():
                matches = list(pattern.finditer(value))
                for match in matches:
                    result["redactions"].append({
                        "pattern": pattern_name,
                        "context": context,
                        "original": match.group(0),
                        "replacement": self.mask,
                    })
                
                value = pattern.sub(self.mask, value)
            
            if value != original_value:
                result["value"] = value
        
        elif isinstance(value, dict):
            new_dict = {}
            for key, val in value.items():
                if key in self.preserved_fields:
                    new_dict[key] = val
                else:
                    nested_result = self._redact_value(val, f"{context}.{key}" if context else key)
                    new_dict[key] = nested_result["value"]
                    result["redactions"].extend(nested_result["redactions"])
            result["value"] = new_dict
        
        elif isinstance(value, list):
            new_list = []
            for i, item in enumerate(value):
                nested_result = self._redact_value(item, f"{context}[{i}]" if context else f"[{i}]")
                new_list.append(nested_result["value"])
                result["redactions"].extend(nested_result["redactions"])
            result["value"] = new_list
        
        return result
    
    def redact_text(self, text: str, file_context: str = "") -> Dict[str, Any]:
        lines = text.splitlines()
        result_lines = []
        result = {
            "redacted_text": "",
            "stats": RedactionResult(),
        }
        
        for line_num, line in enumerate(lines, 1):
            line_result = self._redact_value(line, f"line {line_num}")
            result_lines.append(line_result["value"])
            
            for redaction in line_result["redactions"]:
                result["stats"].add_stat(
                    redaction["pattern"],
                    f"{file_context}:{redaction['context']}",
                )
        
        result["redacted_text"] = "\n".join(result_lines)
        return result
    
    def redact_json(self, data: Dict[str, Any], file_context: str = "") -> Dict[str, Any]:
        result = self._redact_value(data, file_context or "root")
        
        stats = RedactionResult()
        for redaction in result["redactions"]:
            stats.add_stat(
                redaction["pattern"],
                redaction["context"],
            )
        
        return {
            "redacted_data": result["value"],
            "stats": stats,
        }
    
    def redact_file(
        self,
        input_path: Union[str, Path],
        output_path: Optional[Union[str, Path]] = None,
    ) -> RedactionResult:
        in_path = self.settings.resolve_path(input_path)
        
        if not in_path.exists():
            raise_error(
                code=ExitCode.FILE_NOT_FOUND,
                message=f"脱敏文件不存在: {in_path}",
                affected_files=[str(in_path)],
            )
        
        if not in_path.is_file():
            raise_error(
                code=ExitCode.INPUT_ERROR,
                message=f"路径不是文件: {in_path}",
                affected_files=[str(in_path)],
            )
        
        result = RedactionResult()
        result.processed_files = [str(in_path)]
        
        suffix = in_path.suffix.lower()
        output_suffix = self.config.output_suffix
        
        if output_path is None:
            out_path = in_path.parent / f"{in_path.stem}{output_suffix}{suffix}"
        else:
            out_path = self.settings.resolve_path(output_path)
        
        result.output_files = [str(out_path)]
        
        if self.dry_run and self.dry_run_reporter:
            self.dry_run_reporter.record(
                operation_type=OperationType.TRANSFORMATION,
                description="日志脱敏",
                target=str(in_path),
                details={
                    "output": str(out_path),
                    "mask": self.mask,
                    "patterns_count": len(self.patterns),
                    "preserved_fields": list(self.preserved_fields),
                },
                risk_level=RiskLevel.MEDIUM,
                affected_resources=[str(in_path), str(out_path)],
            )
        
        try:
            if suffix == ".json":
                with open(in_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                
                redact_result = self.redact_json(data, str(in_path))
                result = redact_result["stats"]
                result.processed_files = [str(in_path)]
                result.output_files = [str(out_path)]
                
                if not self.dry_run:
                    with open(out_path, "w", encoding="utf-8") as f:
                        json.dump(redact_result["redacted_data"], f, ensure_ascii=False, indent=2)
            
            elif suffix in [".jsonl", ".log", ".txt", ".csv"]:
                with open(in_path, "r", encoding="utf-8") as f:
                    content = f.read()
                
                redact_result = self.redact_text(content, str(in_path))
                result = redact_result["stats"]
                result.processed_files = [str(in_path)]
                result.output_files = [str(out_path)]
                
                if not self.dry_run:
                    with open(out_path, "w", encoding="utf-8") as f:
                        f.write(redact_result["redacted_text"])
            
            else:
                with open(in_path, "r", encoding="utf-8") as f:
                    content = f.read()
                
                redact_result = self.redact_text(content, str(in_path))
                result = redact_result["stats"]
                result.processed_files = [str(in_path)]
                result.output_files = [str(out_path)]
                
                if not self.dry_run:
                    with open(out_path, "w", encoding="utf-8") as f:
                        f.write(redact_result["redacted_text"])
        
        except json.JSONDecodeError as e:
            raise_error(
                code=ExitCode.INVALID_FILE_FORMAT,
                message=f"JSON 解析错误: {e}",
                details={"file": str(in_path)},
                affected_files=[str(in_path)],
                original_exception=e,
            )
        except Exception as e:
            raise_error(
                code=ExitCode.REDACTION_FAILED,
                message=f"脱敏处理失败: {e}",
                details={"file": str(in_path)},
                affected_files=[str(in_path)],
                original_exception=e,
            )
        
        return result
    
    def redact_directory(
        self,
        dir_path: Union[str, Path],
        output_dir: Optional[Union[str, Path]] = None,
        recursive: bool = False,
    ) -> RedactionResult:
        path = self.settings.resolve_path(dir_path)
        
        if not path.exists():
            raise_error(
                code=ExitCode.FILE_NOT_FOUND,
                message=f"目录不存在: {path}",
                affected_files=[str(path)],
            )
        
        if not path.is_dir():
            raise_error(
                code=ExitCode.INPUT_ERROR,
                message=f"路径不是目录: {path}",
                affected_files=[str(path)],
            )
        
        result = RedactionResult()
        
        out_dir = None
        if output_dir:
            out_dir = self.settings.resolve_path(output_dir)
            if not self.dry_run:
                out_dir.mkdir(parents=True, exist_ok=True)
        
        pattern = "**/*" if recursive else "*"
        
        for file_path in sorted(path.glob(pattern)):
            if file_path.is_file():
                try:
                    file_output = None
                    if out_dir:
                        relative_path = file_path.relative_to(path)
                        file_output = out_dir / relative_path.parent / f"{file_path.stem}{self.config.output_suffix}{file_path.suffix}"
                        if not self.dry_run:
                            file_output.parent.mkdir(parents=True, exist_ok=True)
                    
                    file_result = self.redact_file(file_path, file_output)
                    
                    result.total_redactions += file_result.total_redactions
                    for name, stat in file_result.stats.items():
                        if name in result.stats:
                            result.stats[name].count += stat.count
                            result.stats[name].locations.extend(stat.locations)
                        else:
                            result.stats[name] = stat
                    
                    result.processed_files.extend(file_result.processed_files)
                    result.output_files.extend(file_result.output_files)
                    
                except MeridianOpsError as e:
                    result.errors.append({
                        "file": str(file_path),
                        "error": str(e),
                        "code": e.code.value,
                    })
        
        return result
