import typer
import json
import datetime
from dataclasses import dataclass
from typing import Optional, List, Dict, Any
from pathlib import Path
import sys

app = typer.Typer()


@dataclass
class Event:
    event_id: str
    event_type: str
    timestamp: datetime.datetime
    data: Dict[str, Any]


@dataclass
class ReplayResult:
    total_events: int = 0
    filtered_events: int = 0
    processed_events: int = 0
    failed_events: List[Dict[str, Any]] = None
    success_count: int = 0
    failure_count: int = 0

    def __post_init__(self):
        if self.failed_events is None:
            self.failed_events = []


class ExitCode:
    SUCCESS = 0
    FILE_NOT_FOUND = 1
    INVALID_EVENT_FILE = 2
    INVALID_TIME_RANGE = 3
    PROCESSING_ERROR = 4


def validate_event_file(file_path: str) -> List[Event]:
    path = Path(file_path)
    if not path.exists():
        typer.secho(f"错误：文件不存在: {file_path}", fg=typer.colors.RED, err=True)
        raise typer.Exit(code=ExitCode.FILE_NOT_FOUND)

    try:
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)

        if not isinstance(data, list):
            typer.secho("错误：事件文件必须是 JSON 数组格式", fg=typer.colors.RED, err=True)
            raise typer.Exit(code=ExitCode.INVALID_EVENT_FILE)

        events = []
        for idx, item in enumerate(data):
            required_fields = ['event_id', 'event_type', 'timestamp', 'data']
            missing_fields = [field for field in required_fields if field not in item]
            if missing_fields:
                typer.secho(f"错误：事件 {idx} 缺少必填字段: {', '.join(missing_fields)}", fg=typer.colors.RED, err=True)
                raise typer.Exit(code=ExitCode.INVALID_EVENT_FILE)

            try:
                timestamp = datetime.datetime.fromisoformat(item['timestamp'].replace('Z', '+00:00'))
            except ValueError:
                typer.secho(f"错误：事件 {item['event_id']} 的时间戳格式无效", fg=typer.colors.RED, err=True)
                raise typer.Exit(code=ExitCode.INVALID_EVENT_FILE)

            events.append(Event(
                event_id=item['event_id'],
                event_type=item['event_type'],
                timestamp=timestamp,
                data=item['data']
            ))

        typer.secho(f"✓ 事件文件校验通过，共 {len(events)} 个事件", fg=typer.colors.GREEN)
        return events

    except json.JSONDecodeError as e:
        typer.secho(f"错误：JSON 解析失败 - {str(e)}", fg=typer.colors.RED, err=True)
        raise typer.Exit(code=ExitCode.INVALID_EVENT_FILE)


def filter_events_by_time(events: List[Event], start_time: Optional[str], end_time: Optional[str]) -> List[Event]:
    if not start_time and not end_time:
        return events

    start_dt = None
    end_dt = None

    try:
        if start_time:
            start_dt = datetime.datetime.fromisoformat(start_time.replace('Z', '+00:00'))
        if end_time:
            end_dt = datetime.datetime.fromisoformat(end_time.replace('Z', '+00:00'))
    except ValueError:
        typer.secho("错误：时间格式无效，请使用 ISO 8601 格式（如 2024-01-01T00:00:00Z）", fg=typer.colors.RED, err=True)
        raise typer.Exit(code=ExitCode.INVALID_TIME_RANGE)

    filtered = []
    for event in events:
        if start_dt and event.timestamp < start_dt:
            continue
        if end_dt and event.timestamp > end_dt:
            continue
        filtered.append(event)

    return filtered


def mock_process_event_for_testing(event: Event, fail_rate: float = 0.0) -> bool:
    """用于测试的模拟处理函数，支持设置失败率"""
    import random
    return random.random() > fail_rate


def process_event(event: Event) -> bool:
    try:
        if event.data.get('should_fail', False):
            raise Exception("模拟失败")
        return True
    except Exception:
        return False


def dry_run_process_event(event: Event) -> bool:
    """Dry-run 模式下的事件处理，模拟可能的失败"""
    try:
        if event.data.get('should_fail', False):
            raise Exception("模拟失败")
        return True
    except Exception:
        return False


def print_progress(current: int, total: int, prefix: str = "处理进度"):
    if total == 0:
        return
    percent = (current / total) * 100
    bar_length = 40
    filled = int(bar_length * current / total)
    bar = "█" * filled + "░" * (bar_length - filled)
    typer.echo(f"\r{prefix}: [{bar}] {percent:.1f}% ({current}/{total})", nl=False)


def print_summary(result: ReplayResult):
    typer.echo()
    typer.echo("=" * 50)
    typer.secho("回放汇总报告", fg=typer.colors.BLUE, bold=True)
    typer.echo("=" * 50)
    typer.echo(f"总事件数: {result.total_events}")
    typer.echo(f"筛选后事件数: {result.filtered_events}")
    typer.echo(f"已处理事件数: {result.processed_events}")
    typer.secho(f"成功: {result.success_count}", fg=typer.colors.GREEN)
    typer.secho(f"失败: {result.failure_count}", fg=typer.colors.RED)

    if result.failed_events:
        typer.echo()
        typer.secho("失败事件详情:", fg=typer.colors.YELLOW)
        for fail in result.failed_events:
            typer.echo(f"  - {fail['event_id']} ({fail['event_type']}): {fail['reason']}")


@app.command()
def replay(
    event_file: str = typer.Argument(..., help="事件 JSON 文件路径"),
    dry_run: bool = typer.Option(True, "--dry-run/--no-dry-run", help="仅模拟执行，不实际触发事件"),
    start_time: Optional[str] = typer.Option(None, "--start", help="开始时间（ISO 8601 格式）"),
    end_time: Optional[str] = typer.Option(None, "--end", help="结束时间（ISO 8601 格式）"),
    report_file: Optional[str] = typer.Option(None, "--report", help="失败事件报告输出文件")
):
    typer.secho("运营事件回放工具", fg=typer.colors.CYAN, bold=True)
    typer.echo(f"模式: {'Dry-Run' if dry_run else '实际执行'}")
    typer.echo()

    events = validate_event_file(event_file)
    filtered_events = filter_events_by_time(events, start_time, end_time)

    result = ReplayResult(
        total_events=len(events),
        filtered_events=len(filtered_events)
    )

    if len(filtered_events) == 0:
        typer.secho("没有符合时间范围的事件需要处理", fg=typer.colors.YELLOW)
        print_summary(result)
        raise typer.Exit(code=ExitCode.SUCCESS)

    typer.echo(f"\n开始处理 {len(filtered_events)} 个事件...")

    for idx, event in enumerate(filtered_events):
        print_progress(idx + 1, len(filtered_events))
        result.processed_events += 1

        if dry_run:
            success = dry_run_process_event(event)
        else:
            success = process_event(event)

        if success:
            result.success_count += 1
        else:
            result.failure_count += 1
            result.failed_events.append({
                'event_id': event.event_id,
                'event_type': event.event_type,
                'timestamp': event.timestamp.isoformat(),
                'reason': "处理失败"
            })

    print_summary(result)

    if report_file and result.failed_events:
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump(result.failed_events, f, ensure_ascii=False, indent=2)
        typer.secho(f"\n失败事件报告已保存到: {report_file}", fg=typer.colors.YELLOW)

    if result.failure_count > 0:
        raise typer.Exit(code=ExitCode.PROCESSING_ERROR)


@app.command()
def validate(event_file: str = typer.Argument(..., help="待校验的事件 JSON 文件路径")):
    typer.secho("事件文件校验工具", fg=typer.colors.CYAN, bold=True)
    validate_event_file(event_file)


if __name__ == "__main__":
    app()
