import sys
from enum import IntEnum
from typing import Optional, Dict, Any, List
from dataclasses import dataclass, field
from datetime import datetime

from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich import print as rprint


class ExitCode(IntEnum):
    SUCCESS = 0
    
    CONFIG_ERROR = 10
    CONFIG_NOT_FOUND = 11
    CONFIG_PARSE_ERROR = 12
    CONFIG_VALIDATION_ERROR = 13
    
    INPUT_ERROR = 20
    FILE_NOT_FOUND = 21
    FILE_PERMISSION_ERROR = 22
    INVALID_FILE_FORMAT = 23
    INVALID_ARGUMENT = 24
    MISSING_REQUIRED_ARGUMENT = 25
    
    VALIDATION_ERROR = 30
    SCHEMA_MISMATCH = 31
    REQUIRED_FIELD_MISSING = 32
    TYPE_MISMATCH = 33
    CUSTOM_RULE_FAILED = 34
    
    PROCESSING_ERROR = 40
    BATCH_IMPORT_FAILED = 41
    EVENT_REPLAY_FAILED = 42
    REDACTION_FAILED = 43
    RETRY_EXHAUSTED = 44
    
    RESOURCE_ERROR = 50
    DISK_FULL = 51
    MEMORY_EXCEEDED = 52
    TIMEOUT = 53
    
    UNKNOWN_ERROR = 99


ERROR_DESCRIPTIONS: Dict[ExitCode, str] = {
    ExitCode.SUCCESS: "操作成功完成",
    
    ExitCode.CONFIG_ERROR: "配置错误",
    ExitCode.CONFIG_NOT_FOUND: "配置文件未找到",
    ExitCode.CONFIG_PARSE_ERROR: "配置文件解析失败",
    ExitCode.CONFIG_VALIDATION_ERROR: "配置验证失败",
    
    ExitCode.INPUT_ERROR: "输入错误",
    ExitCode.FILE_NOT_FOUND: "文件未找到",
    ExitCode.FILE_PERMISSION_ERROR: "文件权限不足",
    ExitCode.INVALID_FILE_FORMAT: "文件格式无效",
    ExitCode.INVALID_ARGUMENT: "参数无效",
    ExitCode.MISSING_REQUIRED_ARGUMENT: "缺少必需参数",
    
    ExitCode.VALIDATION_ERROR: "验证错误",
    ExitCode.SCHEMA_MISMATCH: "与模式不匹配",
    ExitCode.REQUIRED_FIELD_MISSING: "缺少必填字段",
    ExitCode.TYPE_MISMATCH: "类型不匹配",
    ExitCode.CUSTOM_RULE_FAILED: "自定义规则校验失败",
    
    ExitCode.PROCESSING_ERROR: "处理错误",
    ExitCode.BATCH_IMPORT_FAILED: "批量导入失败",
    ExitCode.EVENT_REPLAY_FAILED: "事件回放失败",
    ExitCode.REDACTION_FAILED: "日志脱敏失败",
    ExitCode.RETRY_EXHAUSTED: "重试次数用尽",
    
    ExitCode.RESOURCE_ERROR: "资源错误",
    ExitCode.DISK_FULL: "磁盘空间不足",
    ExitCode.MEMORY_EXCEEDED: "内存不足",
    ExitCode.TIMEOUT: "操作超时",
    
    ExitCode.UNKNOWN_ERROR: "未知错误",
}


@dataclass
class ErrorContext:
    code: ExitCode
    message: str
    timestamp: datetime = field(default_factory=datetime.now)
    details: Dict[str, Any] = field(default_factory=dict)
    suggestion: Optional[str] = None
    affected_files: List[str] = field(default_factory=list)
    original_exception: Optional[Exception] = None
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "code": self.code.value,
            "code_name": self.code.name,
            "message": self.message,
            "description": ERROR_DESCRIPTIONS.get(self.code, "未知错误"),
            "timestamp": self.timestamp.isoformat(),
            "details": self.details,
            "suggestion": self.suggestion,
            "affected_files": self.affected_files,
        }


class MeridianOpsError(Exception):
    def __init__(
        self,
        code: ExitCode,
        message: str,
        details: Optional[Dict[str, Any]] = None,
        suggestion: Optional[str] = None,
        affected_files: Optional[List[str]] = None,
        original_exception: Optional[Exception] = None,
    ):
        self.code = code
        self.context = ErrorContext(
            code=code,
            message=message,
            details=details or {},
            suggestion=suggestion,
            affected_files=affected_files or [],
            original_exception=original_exception,
        )
        super().__init__(self.format_message())
    
    def format_message(self) -> str:
        base = f"[{self.code.value}] {self.context.message}"
        if self.context.details:
            details_str = ", ".join(f"{k}={v}" for k, v in self.context.details.items())
            base += f" ({details_str})"
        return base
    
    def exit_code(self) -> int:
        return self.code.value


class ErrorHandler:
    def __init__(self, use_color: bool = True):
        self.console = Console(force_terminal=use_color)
        self.use_color = use_color
    
    def handle_error(
        self,
        error: MeridianOpsError,
        verbose: bool = False,
        output_format: str = "text",
    ) -> None:
        if output_format == "json":
            self._print_json_error(error)
        elif output_format == "yaml":
            self._print_yaml_error(error)
        else:
            self._print_human_error(error, verbose)
    
    def _print_json_error(self, error: MeridianOpsError) -> None:
        import json
        output = error.context.to_dict()
        if self.use_color:
            rprint(f"[red]{json.dumps(output, ensure_ascii=False, indent=2)}[/red]")
        else:
            print(json.dumps(output, ensure_ascii=False, indent=2))
    
    def _print_yaml_error(self, error: MeridianOpsError) -> None:
        try:
            import yaml
            output = error.context.to_dict()
            if self.use_color:
                rprint(f"[red]{yaml.dump(output, allow_unicode=True)}[/red]")
            else:
                print(yaml.dump(output, allow_unicode=True))
        except ImportError:
            self._print_json_error(error)
    
    def _print_human_error(self, error: MeridianOpsError, verbose: bool) -> None:
        ctx = error.context
        
        title = f"错误: {ctx.code.value} - {ERROR_DESCRIPTIONS.get(ctx.code, '未知错误')}"
        
        content_lines = [
            f"[bold]消息:[/bold] {ctx.message}",
            "",
        ]
        
        if ctx.details and verbose:
            content_lines.append("[bold]详细信息:[/bold]")
            for key, value in ctx.details.items():
                content_lines.append(f"  {key}: {value}")
        
        if ctx.affected_files:
            content_lines.append("[bold]受影响的文件:[/bold]")
            for f in ctx.affected_files:
                content_lines.append(f"  • {f}")
        
        if ctx.suggestion:
            content_lines.append("")
            content_lines.append(f"[yellow][bold]建议:[/bold] {ctx.suggestion}[/yellow]")
        
        if verbose and ctx.original_exception:
            content_lines.append("")
            content_lines.append("[bold]原始异常:[/bold]")
            content_lines.append(f"  {type(ctx.original_exception).__name__}: {ctx.original_exception}")
        
        content = "\n".join(content_lines)
        
        panel = Panel(
            content,
            title=title,
            title_align="left",
            border_style="red",
        )
        
        self.console.print(panel)
    
    def exit(self, error: Optional[MeridianOpsError] = None) -> None:
        if error:
            sys.exit(error.exit_code())
        sys.exit(ExitCode.SUCCESS)


_error_handler: Optional[ErrorHandler] = None


def get_error_handler(use_color: bool = True) -> ErrorHandler:
    global _error_handler
    if _error_handler is None:
        _error_handler = ErrorHandler(use_color=use_color)
    return _error_handler


def raise_error(
    code: ExitCode,
    message: str,
    details: Optional[Dict[str, Any]] = None,
    suggestion: Optional[str] = None,
    affected_files: Optional[List[str]] = None,
    original_exception: Optional[Exception] = None,
) -> None:
    raise MeridianOpsError(
        code=code,
        message=message,
        details=details,
        suggestion=suggestion,
        affected_files=affected_files,
        original_exception=original_exception,
    )


def handle_and_exit(
    error: MeridianOpsError,
    verbose: bool = False,
    output_format: str = "text",
    use_color: bool = True,
) -> None:
    handler = get_error_handler(use_color=use_color)
    handler.handle_error(error, verbose=verbose, output_format=output_format)
    handler.exit(error)
