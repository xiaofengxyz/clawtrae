import json
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Union

from .config import get_settings, ReplayConfig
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
class ReplayEvent:
    id: str
    type: str
    timestamp: datetime
    payload: Dict[str, Any] = field(default_factory=dict)
    metadata: Dict[str, Any] = field(default_factory=dict)
    delay_ms: int = 0
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "type": self.type,
            "timestamp": self.timestamp.isoformat(),
            "payload": self.payload,
            "metadata": self.metadata,
            "delay_ms": self.delay_ms,
        }


@dataclass
class ReplayResult:
    total_events: int = 0
    replayed_events: int = 0
    skipped_events: int = 0
    failed_events: int = 0
    errors: List[Dict[str, Any]] = None
    event_files: List[str] = None
    duration_ms: float = 0.0
    
    def __post_init__(self):
        if self.errors is None:
            self.errors = []
        if self.event_files is None:
            self.event_files = []


class EventReplayer:
    def __init__(
        self,
        config: Optional[ReplayConfig] = None,
        dry_run: bool = False,
        dry_run_reporter: Optional[DryRunReporter] = None,
    ):
        self.settings = get_settings()
        self.config = config or self.settings.replay
        self.dry_run = dry_run
        self.dry_run_reporter = dry_run_reporter
    
    def _validate_file(self, file_path: Path) -> None:
        if not file_path.exists():
            raise_error(
                code=ExitCode.FILE_NOT_FOUND,
                message=f"事件文件不存在: {file_path}",
                affected_files=[str(file_path)],
                suggestion="请检查文件路径是否正确",
            )
        
        if file_path.suffix.lower() not in self.config.event_extensions:
            raise_error(
                code=ExitCode.INVALID_FILE_FORMAT,
                message=f"不支持的事件文件格式: {file_path.suffix}",
                details={
                    "file": str(file_path),
                    "allowed_extensions": self.config.event_extensions,
                },
                affected_files=[str(file_path)],
                suggestion=f"支持的格式: {', '.join(self.config.event_extensions)}",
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
    
    def _read_json(self, file_path: Path) -> Iterator[Dict[str, Any]]:
        with open(file_path, "r", encoding="utf-8") as f:
            content = json.load(f)
            
            if isinstance(content, list):
                for item in content:
                    yield item
            elif isinstance(content, dict):
                if "events" in content and isinstance(content["events"], list):
                    for item in content["events"]:
                        yield item
                else:
                    yield content
            else:
                raise_error(
                    code=ExitCode.INVALID_FILE_FORMAT,
                    message=f"JSON 事件文件格式无效: {file_path}",
                    affected_files=[str(file_path)],
                )
    
    def _read_events(self, file_path: Path) -> Iterator[Dict[str, Any]]:
        suffix = file_path.suffix.lower()
        
        if suffix in [".jsonl", ".events"]:
            yield from self._read_jsonl(file_path)
        elif suffix == ".json":
            yield from self._read_json(file_path)
        else:
            raise_error(
                code=ExitCode.INVALID_FILE_FORMAT,
                message=f"不支持的文件格式: {suffix}",
                details={"file": str(file_path)},
                affected_files=[str(file_path)],
            )
    
    def _parse_event(self, raw_event: Dict[str, Any]) -> ReplayEvent:
        event_id = raw_event.get("id", raw_event.get("event_id", f"evt_{int(time.time() * 1000)}"))
        event_type = raw_event.get("type", raw_event.get("event_type", "unknown"))
        
        ts_raw = raw_event.get("timestamp", raw_event.get("ts", datetime.now().isoformat()))
        if isinstance(ts_raw, str):
            try:
                timestamp = datetime.fromisoformat(ts_raw)
            except ValueError:
                timestamp = datetime.now()
        elif isinstance(ts_raw, (int, float)):
            timestamp = datetime.fromtimestamp(ts_raw)
        else:
            timestamp = datetime.now()
        
        payload = raw_event.get("payload", raw_event.get("data", {}))
        if isinstance(payload, str):
            try:
                payload = json.loads(payload)
            except json.JSONDecodeError:
                pass
        
        metadata = {k: v for k, v in raw_event.items() if k not in {"id", "type", "timestamp", "payload", "data", "delay_ms"}}
        
        delay_ms = raw_event.get("delay_ms", 0)
        
        return ReplayEvent(
            id=event_id,
            type=event_type,
            timestamp=timestamp,
            payload=payload,
            metadata=metadata,
            delay_ms=delay_ms,
        )
    
    def _replay_event(self, event: ReplayEvent, event_idx: int) -> bool:
        if self.dry_run:
            if self.dry_run_reporter:
                self.dry_run_reporter.record(
                    operation_type=OperationType.API_CALL,
                    description=f"回放事件: {event.type}",
                    target=event.id,
                    details={
                        "event_type": event.type,
                        "event_id": event.id,
                        "index": event_idx,
                        "timestamp": event.timestamp.isoformat(),
                    },
                    risk_level=RiskLevel.MEDIUM,
                )
            return True
        
        if event.delay_ms > 0:
            time.sleep(event.delay_ms / 1000.0)
        
        return True
    
    def replay_file(self, file_path: Union[str, Path], speed: Optional[float] = None) -> ReplayResult:
        path = self.settings.resolve_path(file_path)
        self._validate_file(path)
        
        result = ReplayResult()
        result.event_files = [str(path)]
        
        replay_speed = speed if speed is not None else self.config.default_speed
        
        if self.dry_run and self.dry_run_reporter:
            self.dry_run_reporter.record(
                operation_type=OperationType.FILE_READ,
                description="读取事件文件",
                target=str(path),
                details={
                    "file_extension": path.suffix,
                    "replay_speed": replay_speed,
                },
                risk_level=RiskLevel.LOW,
                affected_resources=[str(path)],
            )
        
        start_time = time.time()
        
        try:
            for event_idx, raw_event in enumerate(self._read_events(path)):
                result.total_events += 1
                
                try:
                    event = self._parse_event(raw_event)
                    
                    if self._replay_event(event, event_idx):
                        result.replayed_events += 1
                    else:
                        result.skipped_events += 1
                        
                except MeridianOpsError as e:
                    result.failed_events += 1
                    result.errors.append({
                        "event_index": event_idx,
                        "error": str(e),
                        "code": e.code.value,
                    })
                    if not self.config.continue_on_error:
                        raise
                        
                except Exception as e:
                    result.failed_events += 1
                    result.errors.append({
                        "event_index": event_idx,
                        "error": str(e),
                        "type": type(e).__name__,
                    })
                    if not self.config.continue_on_error:
                        raise_error(
                            code=ExitCode.EVENT_REPLAY_FAILED,
                            message=f"事件回放失败: {e}",
                            details={"event_index": event_idx},
                            affected_files=[str(path)],
                            original_exception=e,
                        )
        
        except MeridianOpsError:
            raise
        except Exception as e:
            raise_error(
                code=ExitCode.EVENT_REPLAY_FAILED,
                message=f"回放文件失败: {e}",
                details={"file": str(path)},
                affected_files=[str(path)],
                original_exception=e,
            )
        
        result.duration_ms = (time.time() - start_time) * 1000
        return result
    
    def replay_directory(
        self,
        dir_path: Union[str, Path],
        recursive: bool = False,
        speed: Optional[float] = None,
    ) -> ReplayResult:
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
        
        result = ReplayResult()
        
        pattern = "**/*" if recursive else "*"
        
        for file_path in sorted(path.glob(pattern)):
            if file_path.is_file():
                if file_path.suffix.lower() in self.config.event_extensions:
                    try:
                        file_result = self.replay_file(file_path, speed)
                        result.total_events += file_result.total_events
                        result.replayed_events += file_result.replayed_events
                        result.skipped_events += file_result.skipped_events
                        result.failed_events += file_result.failed_events
                        result.errors.extend(file_result.errors)
                        result.event_files.extend(file_result.event_files)
                        result.duration_ms += file_result.duration_ms
                    except MeridianOpsError as e:
                        result.errors.append({
                            "file": str(file_path),
                            "error": str(e),
                            "code": e.code.value,
                        })
                        if not self.config.continue_on_error:
                            raise
        
        return result
