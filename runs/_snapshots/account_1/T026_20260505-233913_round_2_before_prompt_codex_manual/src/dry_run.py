import json
import sys
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from pathlib import Path
from typing import Any, Dict, List, Optional, Union
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.tree import Tree
from rich import print as rprint


class OperationType(str, Enum):
    FILE_READ = "file_read"
    FILE_WRITE = "file_write"
    FILE_DELETE = "file_delete"
    FILE_MOVE = "file_move"
    NETWORK_CALL = "network_call"
    DATABASE_QUERY = "database_query"
    API_CALL = "api_call"
    VALIDATION = "validation"
    TRANSFORMATION = "transformation"
    BATCH_PROCESS = "batch_process"


class RiskLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


@dataclass
class DryRunOperation:
    operation_type: OperationType
    description: str
    target: str
    details: Dict[str, Any] = field(default_factory=dict)
    risk_level: RiskLevel = RiskLevel.MEDIUM
    timestamp: datetime = field(default_factory=datetime.now)
    affected_resources: List[str] = field(default_factory=list)
    estimated_duration_ms: Optional[int] = None
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "operation_type": self.operation_type.value,
            "description": self.description,
            "target": self.target,
            "details": self.details,
            "risk_level": self.risk_level.value,
            "timestamp": self.timestamp.isoformat(),
            "affected_resources": self.affected_resources,
            "estimated_duration_ms": self.estimated_duration_ms,
        }


class DryRunReporter:
    def __init__(self, enabled: bool = True, output_format: str = "text", use_color: bool = True):
        self.enabled = enabled
        self.output_format = output_format
        self.use_color = use_color
        self.operations: List[DryRunOperation] = []
        self._start_time: Optional[datetime] = None
        self._end_time: Optional[datetime] = None
        self._resource_counter: Dict[str, int] = {}
        self._error_warnings: List[str] = []
    
    def start(self) -> None:
        self._start_time = datetime.now()
    
    def record(
        self,
        operation_type: Union[OperationType, str],
        description: str,
        target: str,
        details: Optional[Dict[str, Any]] = None,
        risk_level: RiskLevel = RiskLevel.MEDIUM,
        affected_resources: Optional[List[str]] = None,
        estimated_duration_ms: Optional[int] = None,
    ) -> DryRunOperation:
        if isinstance(operation_type, str):
            operation_type = OperationType(operation_type)
        
        op = DryRunOperation(
            operation_type=operation_type,
            description=description,
            target=target,
            details=details or {},
            risk_level=risk_level,
            affected_resources=affected_resources or [],
            estimated_duration_ms=estimated_duration_ms,
        )
        
        self.operations.append(op)
        
        type_key = operation_type.value
        self._resource_counter[type_key] = self._resource_counter.get(type_key, 0) + 1
        
        return op
    
    def add_warning(self, message: str) -> None:
        self._error_warnings.append(message)
    
    def stop(self) -> None:
        self._end_time = datetime.now()
    
    def get_summary(self) -> Dict[str, Any]:
        total_ops = len(self.operations)
        by_type = dict(self._resource_counter)
        
        risk_counts = {
            "low": 0, "medium": 0, "high": 0, "critical": 0
        }
        for op in self.operations:
            risk_counts[op.risk_level.value] += 1
        
        duration_ms = None
        if self._start_time and self._end_time:
            duration_ms = int((self._end_time - self._start_time).total_seconds() * 1000)
        
        return {
            "total_operations": total_ops,
            "by_operation_type": by_type,
            "by_risk_level": risk_counts,
            "warnings": self._error_warnings,
            "start_time": self._start_time.isoformat() if self._start_time else None,
            "end_time": self._end_time.isoformat() if self._end_time else None,
            "duration_ms": duration_ms,
            "is_dry_run": True,
        }
    
    def report(self) -> None:
        if not self.enabled:
            return
        
        if self.output_format == "json":
            self._report_json()
        elif self.output_format == "yaml":
            self._report_yaml()
        else:
            self._report_text()
    
    def _report_json(self) -> None:
        output = {
            "summary": self.get_summary(),
            "operations": [op.to_dict() for op in self.operations],
        }
        
        json_str = json.dumps(output, ensure_ascii=False, indent=2)
        
        if self.use_color:
            rprint(f"[cyan]{json_str}[/cyan]")
        else:
            print(json_str)
    
    def _report_yaml(self) -> None:
        try:
            import yaml
            output = {
                "summary": self.get_summary(),
                "operations": [op.to_dict() for op in self.operations],
            }
            yaml_str = yaml.dump(output, allow_unicode=True, default_flow_style=False)
            if self.use_color:
                rprint(f"[cyan]{yaml_str}[/cyan]")
            else:
                print(yaml_str)
        except ImportError:
            self._report_json()
    
    def _report_text(self) -> None:
        console = Console(force_terminal=self.use_color)
        
        summary = self.get_summary()
        
        title = "Dry-Run Preview Report"
        if self.use_color:
            title = "Dry-Run Preview Report"
        
        header = Panel(
            f"[bold]{title}[/bold]\n"
            f"Total Operations: [bold cyan]{summary['total_operations']}[/bold cyan]\n"
            f"Status: [bold green]Preview Only, Not Executed[/bold green]",
            border_style="cyan",
        )
        console.print(header)
        
        if summary["by_operation_type"]:
            type_table = Table(title="By Operation Type")
            type_table.add_column("Operation Type", style="cyan")
            type_table.add_column("Count", justify="right", style="green")
            for op_type, count in summary["by_operation_type"].items():
                type_table.add_row(op_type, str(count))
            console.print(type_table)
        
        risk_table = Table(title="By Risk Level")
        risk_styles = {
            "low": "green",
            "medium": "yellow",
            "high": "red",
            "critical": "bold red",
        }
        risk_table.add_column("Risk Level", style="cyan")
        risk_table.add_column("Count", justify="right")
        for level, count in summary["by_risk_level"].items():
            if count > 0:
                risk_table.add_row(level, str(count), style=risk_styles[level])
        console.print(risk_table)
        
        if self.operations:
            ops_tree = Tree("[bold cyan]Operation Details[/bold cyan]")
            for i, op in enumerate(self.operations, 1):
                risk_marker = {
                    RiskLevel.LOW: "[green]LOW[/green]",
                    RiskLevel.MEDIUM: "[yellow]MEDIUM[/yellow]",
                    RiskLevel.HIGH: "[red]HIGH[/red]",
                    RiskLevel.CRITICAL: "[bold red]CRITICAL[/bold red]",
                }.get(op.risk_level, "UNKNOWN")
                
                op_branch = ops_tree.add(
                    f"[bold]{i}. {risk_marker} - {op.description}[/bold]"
                )
                op_branch.add(f"Type: {op.operation_type.value}")
                op_branch.add(f"Target: {op.target}")
                if op.details:
                    details_branch = op_branch.add("Details:")
                    for key, value in op.details.items():
                        details_branch.add(f"{key}: {value}")
                if op.affected_resources:
                    res_branch = op_branch.add("Affected Resources:")
                    for res in op.affected_resources:
                        res_branch.add(f"- {res}")
                if op.estimated_duration_ms:
                    op_branch.add(f"Estimated Duration: {op.estimated_duration_ms}ms")
            
            console.print(ops_tree)
        
        if self._error_warnings:
            warn_panel = Panel(
                "\n".join(f"WARNING: {w}" for w in self._error_warnings),
                title="Warnings",
                border_style="yellow",
            )
            console.print(warn_panel)
        
        footer = Panel(
            "[bold yellow]WARNING: This is a dry-run mode. All operations are preview only and will NOT be executed.[/bold yellow]\n"
            "[bold]Remove the --dry-run flag to actually execute operations.[/bold]",
            border_style="yellow",
        )
        console.print(footer)


_dry_run_reporter: Optional[DryRunReporter] = None


def get_dry_run_reporter(
    enabled: bool = True,
    output_format: str = "text",
    use_color: bool = True,
) -> DryRunReporter:
    global _dry_run_reporter
    if _dry_run_reporter is None:
        _dry_run_reporter = DryRunReporter(
            enabled=enabled,
            output_format=output_format,
            use_color=use_color,
        )
    return _dry_run_reporter


def reset_dry_run_reporter() -> None:
    global _dry_run_reporter
    _dry_run_reporter = None
