import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional
from dataclasses import asdict

import typer
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich import print as rprint

from .config import get_settings, reload_settings, OutputFormat
from .errors import (
    ExitCode,
    MeridianOpsError,
    handle_and_exit,
    get_error_handler,
)
from .dry_run import (
    DryRunReporter,
    reset_dry_run_reporter,
    get_dry_run_reporter,
)
from .importer import BatchImporter, ImportResult
from .replayer import EventReplayer, ReplayResult
from .validator import ConfigValidator, ValidationResult
from .redactor import LogRedactor, RedactionResult


app = typer.Typer(
    name="meridian-ops",
    help="MeridianOps CLI Toolkit - 批量导入、事件回放、配置校验、日志脱敏工具",
    no_args_is_help=True,
    rich_markup_mode="rich",
)

console = Console()


def print_result(result: Any, output_format: str, title: str = "Result") -> None:
    if output_format == "json":
        if hasattr(result, "to_dict"):
            print(json.dumps(result.to_dict(), ensure_ascii=False, indent=2))
        elif isinstance(result, dict):
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            print(json.dumps({"result": str(result)}, ensure_ascii=False, indent=2))
        return
    
    if hasattr(result, "to_dict"):
        data = result.to_dict()
    elif isinstance(result, dict):
        data = result
    else:
        data = {"result": str(result)}
    
    table = Table(title=title, show_header=True)
    table.add_column("Key", style="cyan")
    table.add_column("Value", style="green")
    
    def add_flat_items(d: Dict[str, Any], prefix: str = ""):
        for key, value in d.items():
            full_key = f"{prefix}.{key}" if prefix else key
            if isinstance(value, dict):
                if len(value) < 5:
                    table.add_row(full_key, json.dumps(value, ensure_ascii=False))
                else:
                    table.add_row(full_key, f"<object> ({len(value)} keys)")
            elif isinstance(value, list):
                table.add_row(full_key, f"<list> ({len(value)} items)")
            else:
                table.add_row(full_key, str(value))
    
    add_flat_items(data)
    console.print(table)


def print_summary(summary: Dict[str, Any], title: str = "Summary") -> None:
    panel = Panel(
        f"[bold]{title}[/bold]\n\n" + "\n".join(
            f"  {k}: [green]{v}[/green]" for k, v in summary.items()
        ),
        border_style="green",
    )
    console.print(panel)


@app.callback()
def main_callback(
    ctx: typer.Context,
    dry_run: bool = typer.Option(
        False,
        "--dry-run",
        help="试运行模式，不实际执行操作",
        is_eager=True,
    ),
    output_format: OutputFormat = typer.Option(
        OutputFormat.TEXT,
        "--output-format",
        "-f",
        help="输出格式 (text/json/yaml)",
        case_sensitive=False,
    ),
    no_color: bool = typer.Option(
        False,
        "--no-color",
        help="禁用彩色输出",
    ),
    config_file: Optional[Path] = typer.Option(
        None,
        "--config",
        "-c",
        help="配置文件路径",
        exists=True,
        file_okay=True,
        dir_okay=False,
    ),
    verbose: bool = typer.Option(
        False,
        "--verbose",
        "-v",
        help="详细输出模式",
    ),
):
    ctx.ensure_object(dict)
    ctx.obj["dry_run"] = dry_run
    ctx.obj["output_format"] = output_format.value
    ctx.obj["no_color"] = no_color
    ctx.obj["verbose"] = verbose
    
    reset_dry_run_reporter()
    
    if config_file:
        reload_settings()
        settings = get_settings()
        settings = settings.from_file(config_file)
    
    if dry_run:
        get_dry_run_reporter(
            enabled=True,
            output_format=output_format.value,
            use_color=not no_color,
        ).start()


def handle_error(
    error: MeridianOpsError,
    verbose: bool = False,
    output_format: str = "text",
    no_color: bool = False,
) -> None:
    handler = get_error_handler(use_color=not no_color)
    handler.handle_error(error, verbose=verbose, output_format=output_format)
    sys.exit(error.exit_code())


@app.command(name="import")
def cmd_import(
    ctx: typer.Context,
    path: Path = typer.Argument(
        ...,
        help="导入文件或目录路径",
        exists=True,
    ),
    recursive: bool = typer.Option(
        False,
        "--recursive",
        "-r",
        help="递归处理目录",
    ),
    batch_size: int = typer.Option(
        100,
        "--batch-size",
        "-b",
        help="批量大小",
        min=1,
    ),
):
    """批量导入数据文件

    支持 JSON、CSV、YAML 格式的文件导入。可以导入单个文件或整个目录。

    示例:
        meridian-ops import data/users.json
        meridian-ops import data/ --recursive --batch-size 50
        meridian-ops import data/ --dry-run
    """
    settings = get_settings()
    output_format = ctx.obj["output_format"]
    dry_run = ctx.obj["dry_run"]
    no_color = ctx.obj["no_color"]
    verbose = ctx.obj["verbose"]
    
    try:
        importer = BatchImporter(
            dry_run=dry_run,
            dry_run_reporter=get_dry_run_reporter() if dry_run else None,
        )
        
        if path.is_file():
            result = importer.import_file(path)
        elif path.is_dir():
            result = importer.import_directory(path, recursive=recursive)
        else:
            raise MeridianOpsError(
                code=ExitCode.INPUT_ERROR,
                message=f"无效的路径类型: {path}",
            )
        
        if dry_run:
            reporter = get_dry_run_reporter()
            reporter.stop()
            reporter.report()
        else:
            summary = {
                "Total Items": result.total,
                "Success": result.success,
                "Failed": result.failed,
                "Files": len(result.imported_files),
            }
            print_summary(summary, "Import Completed")
            if result.errors:
                console.print(f"\n[yellow]Warnings/Errors: {len(result.errors)}[/yellow]")
                if verbose:
                    for err in result.errors[:5]:
                        console.print(f"  - {err}")
            
            if result.failed > 0:
                sys.exit(ExitCode.PROCESSING_ERROR)
    
    except MeridianOpsError as e:
        handle_error(e, verbose=verbose, output_format=output_format, no_color=no_color)
    except Exception as e:
        err = MeridianOpsError(
            code=ExitCode.UNKNOWN_ERROR,
            message=f"导入失败: {e}",
            original_exception=e,
        )
        handle_error(err, verbose=verbose, output_format=output_format, no_color=no_color)


@app.command()
def replay(
    ctx: typer.Context,
    path: Path = typer.Argument(
        ...,
        help="事件文件或目录路径",
        exists=True,
    ),
    recursive: bool = typer.Option(
        False,
        "--recursive",
        "-r",
        help="递归处理目录",
    ),
    speed: float = typer.Option(
        1.0,
        "--speed",
        "-s",
        help="回放速度倍数 (0.5=半速, 2.0=双倍速)",
        min=0.1,
    ),
    continue_on_error: bool = typer.Option(
        False,
        "--continue-on-error",
        "-C",
        help="遇到错误时继续执行",
    ),
):
    """回放事件文件

    支持 JSONL 和 JSON 格式的事件文件回放。支持速度控制和延迟执行。

    示例:
        meridian-ops replay events.jsonl
        meridian-ops replay events/ --recursive --speed 2.0
        meridian-ops replay events.jsonl --dry-run
    """
    settings = get_settings()
    output_format = ctx.obj["output_format"]
    dry_run = ctx.obj["dry_run"]
    no_color = ctx.obj["no_color"]
    verbose = ctx.obj["verbose"]
    
    try:
        replayer = EventReplayer(
            dry_run=dry_run,
            dry_run_reporter=get_dry_run_reporter() if dry_run else None,
        )
        
        if continue_on_error:
            replayer.config.continue_on_error = True
        
        if path.is_file():
            result = replayer.replay_file(path, speed=speed)
        elif path.is_dir():
            result = replayer.replay_directory(path, recursive=recursive, speed=speed)
        else:
            raise MeridianOpsError(
                code=ExitCode.INPUT_ERROR,
                message=f"无效的路径类型: {path}",
            )
        
        if dry_run:
            reporter = get_dry_run_reporter()
            reporter.stop()
            reporter.report()
        else:
            summary = {
                "Total Events": result.total_events,
                "Replayed": result.replayed_events,
                "Skipped": result.skipped_events,
                "Failed": result.failed_events,
                "Duration (ms)": f"{result.duration_ms:.2f}",
            }
            print_summary(summary, "Replay Completed")
            
            if result.failed_events > 0:
                sys.exit(ExitCode.PROCESSING_ERROR)
    
    except MeridianOpsError as e:
        handle_error(e, verbose=verbose, output_format=output_format, no_color=no_color)
    except Exception as e:
        err = MeridianOpsError(
            code=ExitCode.UNKNOWN_ERROR,
            message=f"回放失败: {e}",
            original_exception=e,
        )
        handle_error(err, verbose=verbose, output_format=output_format, no_color=no_color)


@app.command()
def validate(
    ctx: typer.Context,
    file: Path = typer.Argument(
        ...,
        help="待校验的配置文件",
        exists=True,
        file_okay=True,
    ),
    schema: Optional[Path] = typer.Option(
        None,
        "--schema",
        "-s",
        help="Schema 文件路径",
        exists=True,
        file_okay=True,
    ),
    strict: bool = typer.Option(
        False,
        "--strict",
        help="严格模式",
    ),
):
    """校验配置文件

    支持 JSON Schema 风格的规则校验。支持 type、required、pattern、enum、format 等规则。

    示例:
        meridian-ops validate config.json --schema schema.json
        meridian-ops validate config.yaml --dry-run
    """
    settings = get_settings()
    output_format = ctx.obj["output_format"]
    dry_run = ctx.obj["dry_run"]
    no_color = ctx.obj["no_color"]
    verbose = ctx.obj["verbose"]
    
    try:
        validator = ConfigValidator(
            dry_run=dry_run,
            dry_run_reporter=get_dry_run_reporter() if dry_run else None,
        )
        
        if strict:
            validator.config.strict_mode = True
        
        result = validator.validate_file(file, schema_path=schema)
        
        if dry_run:
            reporter = get_dry_run_reporter()
            reporter.stop()
            reporter.report()
        else:
            if result.valid:
                summary = {
                    "Status": "VALID",
                    "Total Checks": result.total_checks,
                    "Passed": result.passed_checks,
                    "Warnings": result.warnings,
                    "Fields Checked": len(result.checked_fields),
                }
                print_summary(summary, "Validation Passed")
            else:
                summary = {
                    "Status": "INVALID",
                    "Total Checks": result.total_checks,
                    "Passed": result.passed_checks,
                    "Failed": result.failed_checks,
                    "Warnings": result.warnings,
                }
                print_summary(summary, "Validation Failed")
                
                if result.issues:
                    console.print("\n[bold red]Issues:[/bold red]")
                    for issue in result.issues[:10]:
                        severity_color = "red" if issue.severity == "error" else "yellow"
                        console.print(
                            f"  [{severity_color}]{issue.severity.upper()}[/{severity_color}] "
                            f"[{issue.field}]: {issue.message}"
                        )
                
                sys.exit(ExitCode.VALIDATION_ERROR)
    
    except MeridianOpsError as e:
        handle_error(e, verbose=verbose, output_format=output_format, no_color=no_color)
    except Exception as e:
        err = MeridianOpsError(
            code=ExitCode.UNKNOWN_ERROR,
            message=f"校验失败: {e}",
            original_exception=e,
        )
        handle_error(err, verbose=verbose, output_format=output_format, no_color=no_color)


@app.command()
def redact(
    ctx: typer.Context,
    path: Path = typer.Argument(
        ...,
        help="待脱敏的文件或目录路径",
        exists=True,
    ),
    output: Optional[Path] = typer.Option(
        None,
        "--output",
        "-o",
        help="输出文件或目录路径",
    ),
    recursive: bool = typer.Option(
        False,
        "--recursive",
        "-r",
        help="递归处理目录",
    ),
    preserve: List[str] = typer.Option(
        [],
        "--preserve",
        "-p",
        help="保留不脱敏的字段名 (可多次使用)",
    ),
    mask: str = typer.Option(
        "****",
        "--mask",
        "-m",
        help="脱敏替换字符",
    ),
):
    """日志脱敏

    自动识别并脱敏敏感信息：邮箱、电话、信用卡、SSN、IP地址、UUID、API Key、Token、Password 等。

    示例:
        meridian-ops redact logs/app.log
        meridian-ops redact data/ --recursive --output cleaned/
        meridian-ops redact config.json --preserve username --mask "***"
        meridian-ops redact logs/ --dry-run
    """
    settings = get_settings()
    output_format = ctx.obj["output_format"]
    dry_run = ctx.obj["dry_run"]
    no_color = ctx.obj["no_color"]
    verbose = ctx.obj["verbose"]
    
    try:
        redactor = LogRedactor(
            preserved_fields=preserve,
            dry_run=dry_run,
            dry_run_reporter=get_dry_run_reporter() if dry_run else None,
        )
        
        if mask:
            redactor.mask = mask
        
        if path.is_file():
            result = redactor.redact_file(path, output_path=output)
        elif path.is_dir():
            result = redactor.redact_directory(path, output_dir=output, recursive=recursive)
        else:
            raise MeridianOpsError(
                code=ExitCode.INPUT_ERROR,
                message=f"无效的路径类型: {path}",
            )
        
        if dry_run:
            reporter = get_dry_run_reporter()
            reporter.stop()
            reporter.report()
        else:
            summary = {
                "Total Redactions": result.total_redactions,
                "Files Processed": len(result.processed_files),
                "Output Files": len(result.output_files),
            }
            print_summary(summary, "Redaction Completed")
            
            if result.stats:
                stats_table = Table(title="Redaction Statistics")
                stats_table.add_column("Pattern", style="cyan")
                stats_table.add_column("Count", justify="right", style="green")
                for name, stat in result.stats.items():
                    stats_table.add_row(name, str(stat.count))
                console.print(stats_table)
    
    except MeridianOpsError as e:
        handle_error(e, verbose=verbose, output_format=output_format, no_color=no_color)
    except Exception as e:
        err = MeridianOpsError(
            code=ExitCode.UNKNOWN_ERROR,
            message=f"脱敏失败: {e}",
            original_exception=e,
        )
        handle_error(err, verbose=verbose, output_format=output_format, no_color=no_color)


@app.command()
def examples():
    """显示使用示例

    展示所有命令的常见用法示例。
    """
    examples_text = """
[bold cyan]MeridianOps CLI - 使用示例[/bold cyan]

[bold]1. 批量导入[/bold]
  导入单个文件:
    meridian-ops import data/users.json
  
  递归导入目录:
    meridian-ops import data/ --recursive --batch-size 50
  
  试运行 (不实际执行):
    meridian-ops import data/ --dry-run

[bold]2. 事件回放[/bold]
  回放事件文件:
    meridian-ops replay events.jsonl
  
  双倍速回放:
    meridian-ops replay events/ --recursive --speed 2.0
  
  遇到错误继续执行:
    meridian-ops replay events.jsonl --continue-on-error

[bold]3. 配置校验[/bold]
  使用 Schema 校验:
    meridian-ops validate config.json --schema schema.json
  
  严格模式:
    meridian-ops validate config.yaml --strict

[bold]4. 日志脱敏[/bold]
  脱敏单个文件:
    meridian-ops redact logs/app.log
  
  输出到新目录:
    meridian-ops redact logs/ --recursive --output cleaned_logs/
  
  保留特定字段:
    meridian-ops redact data.json --preserve username --preserve email
  
  自定义掩码:
    meridian-ops redact logs/app.log --mask "***REDACTED***"

[bold]全局选项[/bold]
  禁用颜色:
    meridian-ops --no-color import data.json
  
  JSON 输出:
    meridian-ops --output-format json validate config.json
  
  详细模式:
    meridian-ops -v redact logs/app.log
"""
    console.print(examples_text)


@app.command()
def version():
    """显示版本信息"""
    settings = get_settings()
    console.print(f"[bold]{settings.app_name}[/bold] v{settings.version}")


if __name__ == "__main__":
    app()
