import pandas as pd
import numpy as np
from typing import Dict, List, Optional, Callable, Any
from dataclasses import dataclass, field
from enum import Enum
from datetime import datetime


class RuleStatus(Enum):
    PASS = "pass"
    FAIL = "fail"
    SKIPPED = "skipped"
    ERROR = "error"


class RuleSeverity(Enum):
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"


@dataclass
class RuleResult:
    rule_id: str
    rule_name: str
    status: RuleStatus
    severity: RuleSeverity
    total_count: int = 0
    bad_count: int = 0
    pass_rate: float = 0.0
    execution_time_ms: float = 0.0
    bad_sample: List[Dict] = field(default_factory=list)
    message: str = ""
    metadata: Dict = field(default_factory=dict)


@dataclass
class QualityRule:
    rule_id: str
    rule_name: str
    description: str
    severity: RuleSeverity
    check_function: Callable[[pd.DataFrame], RuleResult]
    enabled: bool = True
    metadata: Dict = field(default_factory=dict)
    
    def run(self, df: pd.DataFrame) -> RuleResult:
        if not self.enabled:
            return RuleResult(
                rule_id=self.rule_id,
                rule_name=self.rule_name,
                status=RuleStatus.SKIPPED,
                severity=self.severity,
                message="规则已禁用"
            )
        
        start_time = datetime.now()
        try:
            result = self.check_function(df)
            result.rule_id = self.rule_id
            result.rule_name = self.rule_name
            result.severity = self.severity
            execution_time = (datetime.now() - start_time).total_seconds() * 1000
            result.execution_time_ms = execution_time
            return result
        except Exception as e:
            execution_time = (datetime.now() - start_time).total_seconds() * 1000
            return RuleResult(
                rule_id=self.rule_id,
                rule_name=self.rule_name,
                status=RuleStatus.ERROR,
                severity=self.severity,
                message=f"执行错误: {str(e)}",
                execution_time_ms=execution_time
            )


@dataclass
class QualitySummary:
    total_rules: int
    passed_rules: int
    failed_rules: int
    skipped_rules: int
    error_rules: int
    overall_pass_rate: float
    total_records: int
    total_bad_records: int
    results: List[RuleResult]
    run_timestamp: datetime


def create_not_null_rule(column: str, rule_id: str = None, rule_name: str = None) -> QualityRule:
    rule_id = rule_id or f"not_null_{column}"
    rule_name = rule_name or f"{column} 非空校验"
    
    def check(df: pd.DataFrame) -> RuleResult:
        if column not in df.columns:
            return RuleResult(
                rule_id=rule_id,
                rule_name=rule_name,
                status=RuleStatus.ERROR,
                severity=RuleSeverity.CRITICAL,
                message=f"列 {column} 不存在"
            )
        
        total = len(df)
        bad_count = df[column].isna().sum()
        pass_count = total - bad_count
        pass_rate = pass_count / total if total > 0 else 1.0
        
        bad_sample = []
        if bad_count > 0:
            bad_df = df[df[column].isna()].head(10)
            bad_sample = bad_df.to_dict('records')
        
        status = RuleStatus.PASS if bad_count == 0 else RuleStatus.FAIL
        
        return RuleResult(
            rule_id=rule_id,
            rule_name=rule_name,
            status=status,
            severity=RuleSeverity.CRITICAL,
            total_count=total,
            bad_count=bad_count,
            pass_rate=pass_rate,
            bad_sample=bad_sample,
            message=f"非空校验: {pass_count}/{total} 条通过"
        )
    
    return QualityRule(
        rule_id=rule_id,
        rule_name=rule_name,
        description=f"检查 {column} 列是否存在空值",
        severity=RuleSeverity.CRITICAL,
        check_function=check
    )


def create_range_rule(column: str, min_val: float, max_val: float, 
                      rule_id: str = None, rule_name: str = None) -> QualityRule:
    rule_id = rule_id or f"range_{column}"
    rule_name = rule_name or f"{column} 范围校验"
    
    def check(df: pd.DataFrame) -> RuleResult:
        if column not in df.columns:
            return RuleResult(
                rule_id=rule_id,
                rule_name=rule_name,
                status=RuleStatus.ERROR,
                severity=RuleSeverity.WARNING,
                message=f"列 {column} 不存在"
            )
        
        total = len(df)
        non_null_df = df[df[column].notna()]
        valid_mask = (non_null_df[column] >= min_val) & (non_null_df[column] <= max_val)
        bad_count = total - valid_mask.sum() - (total - len(non_null_df))
        pass_count = valid_mask.sum()
        pass_rate = pass_count / total if total > 0 else 1.0
        
        bad_sample = []
        if bad_count > 0:
            bad_df = df[(df[column].notna()) & ((df[column] < min_val) | (df[column] > max_val))].head(10)
            bad_sample = bad_df.to_dict('records')
        
        status = RuleStatus.PASS if bad_count == 0 else RuleStatus.FAIL
        
        return RuleResult(
            rule_id=rule_id,
            rule_name=rule_name,
            status=status,
            severity=RuleSeverity.WARNING,
            total_count=total,
            bad_count=bad_count,
            pass_rate=pass_rate,
            bad_sample=bad_sample,
            message=f"范围校验 [{min_val}, {max_val}]: {pass_count}/{total} 条通过"
        )
    
    return QualityRule(
        rule_id=rule_id,
        rule_name=rule_name,
        description=f"检查 {column} 列值是否在 [{min_val}, {max_val}] 范围内",
        severity=RuleSeverity.WARNING,
        check_function=check
    )


def create_allowed_values_rule(column: str, allowed_values: List[Any], 
                               rule_id: str = None, rule_name: str = None) -> QualityRule:
    rule_id = rule_id or f"allowed_values_{column}"
    rule_name = rule_name or f"{column} 枚举值校验"
    
    def check(df: pd.DataFrame) -> RuleResult:
        if column not in df.columns:
            return RuleResult(
                rule_id=rule_id,
                rule_name=rule_name,
                status=RuleStatus.ERROR,
                severity=RuleSeverity.ERROR,
                message=f"列 {column} 不存在"
            )
        
        total = len(df)
        non_null_df = df[df[column].notna()]
        valid_mask = non_null_df[column].isin(allowed_values)
        bad_count = total - valid_mask.sum() - (total - len(non_null_df))
        pass_count = valid_mask.sum()
        pass_rate = pass_count / total if total > 0 else 1.0
        
        bad_sample = []
        if bad_count > 0:
            bad_df = df[(df[column].notna()) & (~df[column].isin(allowed_values))].head(10)
            bad_sample = bad_df.to_dict('records')
        
        status = RuleStatus.PASS if bad_count == 0 else RuleStatus.FAIL
        
        return RuleResult(
            rule_id=rule_id,
            rule_name=rule_name,
            status=status,
            severity=RuleSeverity.ERROR,
            total_count=total,
            bad_count=bad_count,
            pass_rate=pass_rate,
            bad_sample=bad_sample,
            message=f"枚举值校验 {allowed_values}: {pass_count}/{total} 条通过"
        )
    
    return QualityRule(
        rule_id=rule_id,
        rule_name=rule_name,
        description=f"检查 {column} 列值是否在允许的值列表中",
        severity=RuleSeverity.ERROR,
        check_function=check
    )


def create_positive_rule(column: str, rule_id: str = None, rule_name: str = None) -> QualityRule:
    rule_id = rule_id or f"positive_{column}"
    rule_name = rule_name or f"{column} 正值校验"
    
    def check(df: pd.DataFrame) -> RuleResult:
        if column not in df.columns:
            return RuleResult(
                rule_id=rule_id,
                rule_name=rule_name,
                status=RuleStatus.ERROR,
                severity=RuleSeverity.ERROR,
                message=f"列 {column} 不存在"
            )
        
        total = len(df)
        non_null_df = df[df[column].notna()]
        valid_mask = non_null_df[column] > 0
        bad_count = total - valid_mask.sum() - (total - len(non_null_df))
        pass_count = valid_mask.sum()
        pass_rate = pass_count / total if total > 0 else 1.0
        
        bad_sample = []
        if bad_count > 0:
            bad_df = df[(df[column].notna()) & (df[column] <= 0)].head(10)
            bad_sample = bad_df.to_dict('records')
        
        status = RuleStatus.PASS if bad_count == 0 else RuleStatus.FAIL
        
        return RuleResult(
            rule_id=rule_id,
            rule_name=rule_name,
            status=status,
            severity=RuleSeverity.ERROR,
            total_count=total,
            bad_count=bad_count,
            pass_rate=pass_rate,
            bad_sample=bad_sample,
            message=f"正值校验: {pass_count}/{total} 条通过"
        )
    
    return QualityRule(
        rule_id=rule_id,
        rule_name=rule_name,
        description=f"检查 {column} 列值是否为正数",
        severity=RuleSeverity.ERROR,
        check_function=check
    )


def create_rate_between_rule(numerator_col: str, denominator_col: str, 
                             rule_id: str = None, rule_name: str = None) -> QualityRule:
    rule_id = rule_id or f"rate_between_{numerator_col}_{denominator_col}"
    rule_name = rule_name or f"{numerator_col}/{denominator_col} 比例校验"
    
    def check(df: pd.DataFrame) -> RuleResult:
        if numerator_col not in df.columns or denominator_col not in df.columns:
            return RuleResult(
                rule_id=rule_id,
                rule_name=rule_name,
                status=RuleStatus.ERROR,
                severity=RuleSeverity.CRITICAL,
                message=f"列 {numerator_col} 或 {denominator_col} 不存在"
            )
        
        total = len(df)
        valid_mask = (df[denominator_col] == 0) | (df[numerator_col] <= df[denominator_col])
        bad_count = total - valid_mask.sum()
        pass_count = valid_mask.sum()
        pass_rate = pass_count / total if total > 0 else 1.0
        
        bad_sample = []
        if bad_count > 0:
            bad_df = df[(df[denominator_col] > 0) & (df[numerator_col] > df[denominator_col])].head(10)
            bad_sample = bad_df.to_dict('records')
        
        status = RuleStatus.PASS if bad_count == 0 else RuleStatus.FAIL
        
        return RuleResult(
            rule_id=rule_id,
            rule_name=rule_name,
            status=status,
            severity=RuleSeverity.CRITICAL,
            total_count=total,
            bad_count=bad_count,
            pass_rate=pass_rate,
            bad_sample=bad_sample,
            message=f"比例校验: {pass_count}/{total} 条通过 ({numerator_col} ≤ {denominator_col})"
        )
    
    return QualityRule(
        rule_id=rule_id,
        rule_name=rule_name,
        description=f"检查 {numerator_col} 是否不大于 {denominator_col}",
        severity=RuleSeverity.CRITICAL,
        check_function=check
    )


def get_default_fulfillment_rules() -> List[QualityRule]:
    return [
        create_not_null_rule('date'),
        create_not_null_rule('warehouse'),
        create_not_null_rule('carrier'),
        create_not_null_rule('total_orders'),
        create_not_null_rule('late_orders'),
        create_not_null_rule('on_time_orders'),
        create_positive_rule('total_orders'),
        create_range_rule('late_rate', 0.0, 1.0, rule_name='延迟率范围校验'),
        create_rate_between_rule('late_orders', 'total_orders', rule_name='延迟订单数 ≤ 总订单数'),
        create_rate_between_rule('on_time_orders', 'total_orders', rule_name='准时订单数 ≤ 总订单数'),
        create_allowed_values_rule(
            'warehouse', 
            ['WH-1', 'WH-2', 'WH-3'], 
            rule_name='仓库名称枚举校验'
        )
    ]


class QualityEngine:
    def __init__(self, rules: Optional[List[QualityRule]] = None):
        self.rules = rules or []
    
    def add_rule(self, rule: QualityRule):
        self.rules.append(rule)
    
    def add_rules(self, rules: List[QualityRule]):
        self.rules.extend(rules)
    
    def run(self, df: pd.DataFrame) -> QualitySummary:
        results = []
        for rule in self.rules:
            result = rule.run(df)
            results.append(result)
        
        total_rules = len(results)
        passed = sum(1 for r in results if r.status == RuleStatus.PASS)
        failed = sum(1 for r in results if r.status == RuleStatus.FAIL)
        skipped = sum(1 for r in results if r.status == RuleStatus.SKIPPED)
        errors = sum(1 for r in results if r.status == RuleStatus.ERROR)
        
        total_records = len(df)
        total_bad = sum(r.bad_count for r in results if r.status != RuleStatus.ERROR)
        
        overall_pass_rate = passed / total_rules if total_rules > 0 else 0
        
        return QualitySummary(
            total_rules=total_rules,
            passed_rules=passed,
            failed_rules=failed,
            skipped_rules=skipped,
            error_rules=errors,
            overall_pass_rate=overall_pass_rate,
            total_records=total_records,
            total_bad_records=total_bad,
            results=results,
            run_timestamp=datetime.now()
        )


@dataclass
class BadDataSummary:
    total_bad_records: int
    bad_by_rule: Dict[str, int]
    bad_by_severity: Dict[str, int]
    top_rules: List[Dict]
    sample_records: List[Dict]


def generate_bad_data_summary(summary: QualitySummary) -> BadDataSummary:
    bad_by_rule = {}
    bad_by_severity = {}
    all_samples = []
    
    for result in summary.results:
        if result.bad_count > 0:
            bad_by_rule[result.rule_name] = result.bad_count
            severity_key = result.severity.value
            bad_by_severity[severity_key] = bad_by_severity.get(severity_key, 0) + result.bad_count
            all_samples.extend(result.bad_sample)
    
    top_rules = sorted(
        [{'name': k, 'count': v} for k, v in bad_by_rule.items()],
        key=lambda x: x['count'],
        reverse=True
    )[:5]
    
    return BadDataSummary(
        total_bad_records=summary.total_bad_records,
        bad_by_rule=bad_by_rule,
        bad_by_severity=bad_by_severity,
        top_rules=top_rules,
        sample_records=all_samples[:20]
    )


def print_bad_data_summary(summary: BadDataSummary):
    print("\n" + "=" * 80)
    print("坏数据摘要")
    print("=" * 80)
    print(f"坏数据总条数: {summary.total_bad_records}")
    
    print(f"\n按规则统计:")
    for rule, count in summary.bad_by_rule.items():
        print(f"  - {rule}: {count} 条")
    
    print(f"\n按严重程度统计:")
    for severity, count in summary.bad_by_severity.items():
        print(f"  - {severity}: {count} 条")
    
    print(f"\nTOP 问题规则:")
    for i, item in enumerate(summary.top_rules, 1):
        print(f"  {i}. {item['name']}: {item['count']} 条")
    
    if summary.sample_records:
        print(f"\n坏数据样本 (前{len(summary.sample_records)}条):")
        for i, sample in enumerate(summary.sample_records, 1):
            print(f"  {i}. {sample}")
