import csv
import json
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Union
from dataclasses import dataclass

from .config import get_settings, BatchImportConfig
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
class ImportResult:
    total: int = 0
    success: int = 0
    failed: int = 0
    errors: List[Dict[str, Any]] = None
    imported_files: List[str] = None
    
    def __post_init__(self):
        if self.errors is None:
            self.errors = []
        if self.imported_files is None:
            self.imported_files = []


class BatchImporter:
    def __init__(
        self,
        config: Optional[BatchImportConfig] = None,
        dry_run: bool = False,
        dry_run_reporter: Optional[DryRunReporter] = None,
    ):
        self.settings = get_settings()
        self.config = config or self.settings.batch_import
        self.dry_run = dry_run
        self.dry_run_reporter = dry_run_reporter
    
    def _validate_file(self, file_path: Path) -> None:
        if not file_path.exists():
            raise_error(
                code=ExitCode.FILE_NOT_FOUND,
                message=f"导入文件不存在: {file_path}",
                affected_files=[str(file_path)],
                suggestion="请检查文件路径是否正确，确保文件存在且有读取权限",
            )
        
        if file_path.suffix.lower() not in self.config.allowed_extensions:
            raise_error(
                code=ExitCode.INVALID_FILE_FORMAT,
                message=f"不支持的文件格式: {file_path.suffix}",
                details={
                    "file": str(file_path),
                    "allowed_extensions": self.config.allowed_extensions,
                },
                affected_files=[str(file_path)],
                suggestion=f"支持的格式: {', '.join(self.config.allowed_extensions)}",
            )
    
    def _read_json(self, file_path: Path) -> Iterator[Dict[str, Any]]:
        with open(file_path, "r", encoding="utf-8") as f:
            content = json.load(f)
            
            if isinstance(content, list):
                for item in content:
                    yield item
            elif isinstance(content, dict):
                yield content
            else:
                raise_error(
                    code=ExitCode.INVALID_FILE_FORMAT,
                    message=f"JSON 文件格式无效，期望数组或对象: {file_path}",
                    affected_files=[str(file_path)],
                )
    
    def _read_csv(self, file_path: Path) -> Iterator[Dict[str, Any]]:
        with open(file_path, "r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                yield row
    
    def _read_yaml(self, file_path: Path) -> Iterator[Dict[str, Any]]:
        try:
            import yaml
        except ImportError:
            raise_error(
                code=ExitCode.CONFIG_ERROR,
                message="YAML 支持需要安装 pyyaml",
                suggestion="运行: pip install pyyaml",
            )
        
        with open(file_path, "r", encoding="utf-8") as f:
            content = yaml.safe_load(f)
            
            if isinstance(content, list):
                for item in content:
                    yield item
            elif isinstance(content, dict):
                yield content
            else:
                raise_error(
                    code=ExitCode.INVALID_FILE_FORMAT,
                    message=f"YAML 文件格式无效: {file_path}",
                    affected_files=[str(file_path)],
                )
    
    def _read_jsonl(self, file_path: Path) -> Iterator[Dict[str, Any]]:
        with open(file_path, "r", encoding="utf-8") as f:
            for line_num, line in enumerate(f, 1):
                line = line.strip()
                if not line:
                    continue
                try:
                    yield json.loads(line)
                except json.JSONDecodeError as e:
                    raise_error(
                        code=ExitCode.INVALID_FILE_FORMAT,
                        message=f"JSONL 解析错误 (行 {line_num}): {e}",
                        details={"file": str(file_path), "line": line_num},
                        affected_files=[str(file_path)],
                        original_exception=e,
                    )
    
    def _read_items(self, file_path: Path) -> Iterator[Dict[str, Any]]:
        suffix = file_path.suffix.lower()
        
        readers = {
            ".json": self._read_json,
            ".jsonl": self._read_jsonl,
            ".csv": self._read_csv,
            ".yaml": self._read_yaml,
            ".yml": self._read_yaml,
        }
        
        reader = readers.get(suffix)
        if reader is None:
            raise_error(
                code=ExitCode.INVALID_FILE_FORMAT,
                message=f"不支持的文件格式: {suffix}",
                details={"file": str(file_path)},
                affected_files=[str(file_path)],
            )
        
        yield from reader(file_path)
    
    def _batch_items(
        self, items: Iterator[Dict[str, Any]]
    ) -> Iterator[List[Dict[str, Any]]]:
        batch: List[Dict[str, Any]] = []
        for item in items:
            batch.append(item)
            if len(batch) >= self.config.batch_size:
                yield batch
                batch = []
        if batch:
            yield batch
    
    def _process_batch(self, batch: List[Dict[str, Any]], batch_num: int) -> int:
        if self.dry_run:
            if self.dry_run_reporter:
                self.dry_run_reporter.record(
                    operation_type=OperationType.BATCH_PROCESS,
                    description=f"导入批次 #{batch_num}",
                    target=f"batch_{batch_num}",
                    details={
                        "batch_size": len(batch),
                        "batch_number": batch_num,
                    },
                    risk_level=RiskLevel.MEDIUM,
                )
            return len(batch)
        
        return len(batch)
    
    def import_file(self, file_path: Union[str, Path]) -> ImportResult:
        path = self.settings.resolve_path(file_path)
        self._validate_file(path)
        
        result = ImportResult()
        result.imported_files = [str(path)]
        
        if self.dry_run and self.dry_run_reporter:
            self.dry_run_reporter.record(
                operation_type=OperationType.FILE_READ,
                description=f"读取导入文件",
                target=str(path),
                details={"file_extension": path.suffix},
                risk_level=RiskLevel.LOW,
                affected_resources=[str(path)],
            )
        
        try:
            items = list(self._read_items(path))
            result.total = len(items)
            
            for batch_num, batch in enumerate(self._batch_items(iter(items)), 1):
                try:
                    success_count = self._process_batch(batch, batch_num)
                    result.success += success_count
                except Exception as e:
                    result.failed += len(batch)
                    result.errors.append({
                        "batch": batch_num,
                        "error": str(e),
                        "count": len(batch),
                    })
        
        except MeridianOpsError:
            raise
        except Exception as e:
            raise_error(
                code=ExitCode.BATCH_IMPORT_FAILED,
                message=f"导入文件失败: {e}",
                details={"file": str(path)},
                affected_files=[str(path)],
                original_exception=e,
            )
        
        return result
    
    def import_directory(
        self,
        dir_path: Union[str, Path],
        recursive: bool = False,
    ) -> ImportResult:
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
        
        result = ImportResult()
        
        pattern = "**/*" if recursive else "*"
        
        for file_path in sorted(path.glob(pattern)):
            if file_path.is_file():
                if file_path.suffix.lower() in self.config.allowed_extensions:
                    try:
                        file_result = self.import_file(file_path)
                        result.total += file_result.total
                        result.success += file_result.success
                        result.failed += file_result.failed
                        result.errors.extend(file_result.errors)
                        result.imported_files.extend(file_result.imported_files)
                    except MeridianOpsError as e:
                        result.errors.append({
                            "file": str(file_path),
                            "error": str(e),
                            "code": e.code.value,
                        })
        
        return result
