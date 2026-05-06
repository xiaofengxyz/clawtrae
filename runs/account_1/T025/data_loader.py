import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any


def generate_sample_fulfillment_data(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    warehouses: Optional[List[str]] = None,
    carriers: Optional[List[str]] = None,
    num_orders: int = 1000
) -> pd.DataFrame:
    if start_date is None:
        start_date = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")
    if end_date is None:
        end_date = datetime.now().strftime("%Y-%m-%d")
    if warehouses is None:
        warehouses = ["WH-001", "WH-002", "WH-003", "WH-004"]
    if carriers is None:
        carriers = ["顺丰速运", "京东物流", "中通快递", "圆通速递", "申通快递"]
    
    start_dt = datetime.strptime(start_date, "%Y-%m-%d")
    end_dt = datetime.strptime(end_date, "%Y-%m-%d")
    date_range = pd.date_range(start=start_dt, end=end_dt, freq="D")
    
    np.random.seed(42)
    
    data = []
    for i in range(num_orders):
        order_date = np.random.choice(date_range)
        warehouse = np.random.choice(warehouses)
        carrier = np.random.choice(carriers)
        
        promised_delivery_days = np.random.randint(1, 5)
        actual_delivery_days = promised_delivery_days + np.random.randint(-1, 4)
        
        promised_delivery_date = order_date + timedelta(days=promised_delivery_days)
        actual_delivery_date = order_date + timedelta(days=actual_delivery_days)
        
        on_time = actual_delivery_date <= promised_delivery_date
        
        order_value = round(np.random.uniform(50, 5000), 2)
        items_count = np.random.randint(1, 10)
        
        is_exception = False
        exception_type = None
        exception_reason = None
        
        if not on_time:
            is_exception = True
            exception_type = "延迟配送"
            exception_reason = np.random.choice([
                "天气原因延误",
                "仓库备货延迟",
                "承运商爆仓",
                "地址信息错误",
                "节假日影响",
                "其他原因"
            ])
        elif np.random.random() < 0.05:
            is_exception = True
            exception_type = np.random.choice([
                "货物损坏",
                "包裹丢失",
                "客户拒收",
                "重复发货",
                "错误分拣"
            ])
            exception_reason = f"发生{exception_type}异常"
        
        data.append({
            "order_id": f"ORD-{str(i+1).zfill(8)}",
            "order_date": order_date.strftime("%Y-%m-%d"),
            "warehouse": warehouse,
            "carrier": carrier,
            "promised_delivery_date": promised_delivery_date.strftime("%Y-%m-%d"),
            "actual_delivery_date": actual_delivery_date.strftime("%Y-%m-%d"),
            "on_time": on_time,
            "order_value": order_value,
            "items_count": items_count,
            "is_exception": is_exception,
            "exception_type": exception_type,
            "exception_reason": exception_reason,
            "city": np.random.choice(["北京", "上海", "广州", "深圳", "杭州", "成都", "武汉", "南京"])
        })
    
    return pd.DataFrame(data)


def load_fulfillment_data(
    path: Optional[str] = None,
    use_sample: bool = True,
    sample_params: Optional[Dict[str, Any]] = None
) -> pd.DataFrame:
    if path is not None:
        try:
            df = pd.read_csv(path, parse_dates=["order_date", "promised_delivery_date", "actual_delivery_date"])
            return df
        except FileNotFoundError:
            if use_sample:
                print(f"文件 {path} 未找到，使用示例数据")
            else:
                raise
    
    if use_sample:
        params = sample_params or {}
        return generate_sample_fulfillment_data(**params)
    
    raise ValueError("必须提供数据路径或启用示例数据")


def filter_data(
    df: pd.DataFrame,
    warehouses: Optional[List[str]] = None,
    carriers: Optional[List[str]] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
) -> pd.DataFrame:
    filtered = df.copy()
    
    if warehouses and len(warehouses) > 0:
        filtered = filtered[filtered["warehouse"].isin(warehouses)]
    
    if carriers and len(carriers) > 0:
        filtered = filtered[filtered["carrier"].isin(carriers)]
    
    if start_date:
        start_dt = pd.to_datetime(start_date).date()
        if pd.api.types.is_datetime64_any_dtype(filtered["order_date"]):
            filtered = filtered[filtered["order_date"].dt.date >= start_dt]
        else:
            filtered = filtered[filtered["order_date"] >= start_date]
    
    if end_date:
        end_dt = pd.to_datetime(end_date).date()
        if pd.api.types.is_datetime64_any_dtype(filtered["order_date"]):
            filtered = filtered[filtered["order_date"].dt.date <= end_dt]
        else:
            filtered = filtered[filtered["order_date"] <= end_date]
    
    return filtered


def calculate_ontime_rate_by_date(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return pd.DataFrame(columns=["order_date", "total_orders", "ontime_orders", "ontime_rate"])
    
    daily_stats = df.groupby("order_date").agg({
        "order_id": "count",
        "on_time": "sum"
    }).reset_index()
    
    daily_stats.columns = ["order_date", "total_orders", "ontime_orders"]
    daily_stats["ontime_rate"] = (daily_stats["ontime_orders"] / daily_stats["total_orders"] * 100).round(2)
    
    return daily_stats.sort_values("order_date")


def calculate_ontime_rate_by_warehouse(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return pd.DataFrame(columns=["warehouse", "total_orders", "ontime_orders", "ontime_rate"])
    
    warehouse_stats = df.groupby("warehouse").agg({
        "order_id": "count",
        "on_time": "sum"
    }).reset_index()
    
    warehouse_stats.columns = ["warehouse", "total_orders", "ontime_orders"]
    warehouse_stats["ontime_rate"] = (warehouse_stats["ontime_orders"] / warehouse_stats["total_orders"] * 100).round(2)
    
    return warehouse_stats.sort_values("ontime_rate", ascending=False)


def calculate_ontime_rate_by_carrier(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return pd.DataFrame(columns=["carrier", "total_orders", "ontime_orders", "ontime_rate"])
    
    carrier_stats = df.groupby("carrier").agg({
        "order_id": "count",
        "on_time": "sum"
    }).reset_index()
    
    carrier_stats.columns = ["carrier", "total_orders", "ontime_orders"]
    carrier_stats["ontime_rate"] = (carrier_stats["ontime_orders"] / carrier_stats["total_orders"] * 100).round(2)
    
    return carrier_stats.sort_values("ontime_rate", ascending=False)


def get_exception_summary(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return pd.DataFrame(columns=["exception_type", "count", "percentage"])
    
    exception_df = df[df["is_exception"] == True]
    
    if exception_df.empty:
        return pd.DataFrame(columns=["exception_type", "count", "percentage"])
    
    exception_summary = exception_df.groupby("exception_type").agg({
        "order_id": "count"
    }).reset_index()
    
    exception_summary.columns = ["exception_type", "count"]
    total_exceptions = exception_summary["count"].sum()
    exception_summary["percentage"] = (exception_summary["count"] / total_exceptions * 100).round(2)
    
    return exception_summary.sort_values("count", ascending=False)


def get_exception_orders(df: pd.DataFrame, exception_type: Optional[str] = None) -> pd.DataFrame:
    if df.empty:
        return pd.DataFrame(columns=[
            "order_id", "order_date", "warehouse", "carrier", 
            "exception_type", "exception_reason", "order_value"
        ])
    
    exception_df = df[df["is_exception"] == True]
    
    if exception_type:
        exception_df = exception_df[exception_df["exception_type"] == exception_type]
    
    result_columns = [
        "order_id", "order_date", "warehouse", "carrier", 
        "exception_type", "exception_reason", "order_value", "city"
    ]
    
    available_columns = [col for col in result_columns if col in exception_df.columns]
    
    return exception_df[available_columns].sort_values("order_date", ascending=False)


def get_unique_values(df: pd.DataFrame, column: str) -> List[str]:
    if df.empty or column not in df.columns:
        return []
    return sorted(df[column].dropna().unique().tolist())


def get_date_range(df: pd.DataFrame) -> tuple:
    if df.empty:
        today = datetime.now()
        default_start = today - timedelta(days=30)
        return (default_start.strftime("%Y-%m-%d"), today.strftime("%Y-%m-%d"))
    
    min_date = df["order_date"].min()
    max_date = df["order_date"].max()
    
    if isinstance(min_date, str):
        return (min_date, max_date)
    return (min_date.strftime("%Y-%m-%d"), max_date.strftime("%Y-%m-%d"))


def summarize_kpis(df: pd.DataFrame) -> dict:
    return {"rows": len(df), "columns": list(df.columns)}


KPI_DEFINITIONS = {
    "准时率": {
        "计算公式": "准时配送订单数 ÷ 总配送订单数 × 100%",
        "数据口径": "实际配送日期 ≤ 承诺配送日期 视为准时",
        "统计维度": "支持按仓库、承运商、日期维度筛选",
        "异常说明": "当筛选条件无数据时显示空状态"
    },
    "异常订单": {
        "类型说明": [
            "延迟配送：实际配送日期晚于承诺配送日期",
            "货物损坏：客户反馈货物在运输过程中损坏",
            "包裹丢失：包裹在运输过程中丢失",
            "客户拒收：客户拒绝签收包裹",
            "重复发货：同一订单重复发货",
            "错误分拣：包裹分拣到错误的目的地"
        ],
        "处理流程": "发现异常 → 核实情况 → 通知客户 → 执行补救措施 → 记录处理结果",
        "数据来源": "WMS系统、TMS系统、客服反馈"
    },
    "筛选器联动逻辑": {
        "仓库": "影响所有 KPI 统计和异常订单列表",
        "承运商": "影响所有 KPI 统计和异常订单列表",
        "日期范围": "影响所有 KPI 统计和异常订单列表",
        "联动规则": "筛选器之间相互独立，但组合生效"
    }
}


REQUIRED_COLUMNS = [
    "order_id", "order_date", "warehouse", "carrier",
    "promised_delivery_date", "actual_delivery_date", "on_time",
    "order_value", "items_count", "is_exception"
]


class DataQualityIssue:
    def __init__(
        self,
        issue_type: str,
        severity: str,
        description: str,
        affected_rows: int = 0,
        affected_columns: List[str] = None,
        sample_values: List[Any] = None
    ):
        self.issue_type = issue_type
        self.severity = severity
        self.description = description
        self.affected_rows = affected_rows
        self.affected_columns = affected_columns or []
        self.sample_values = sample_values or []
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "issue_type": self.issue_type,
            "severity": self.severity,
            "description": self.description,
            "affected_rows": self.affected_rows,
            "affected_columns": self.affected_columns,
            "sample_values": self.sample_values[:5] if self.sample_values else []
        }


def check_data_quality(df: pd.DataFrame) -> Dict[str, Any]:
    issues = []
    stats = {}
    
    if df.empty:
        issues.append(DataQualityIssue(
            issue_type="empty_dataframe",
            severity="error",
            description="数据框为空，没有任何数据",
            affected_rows=0
        ))
        return {
            "passed": False,
            "stats": stats,
            "issues": [i.to_dict() for i in issues],
            "summary": {"errors": 1, "warnings": 0, "infos": 0}
        }
    
    stats["total_rows"] = len(df)
    stats["total_columns"] = len(df.columns)
    stats["columns"] = list(df.columns)
    
    missing_required = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing_required:
        issues.append(DataQualityIssue(
            issue_type="missing_columns",
            severity="error",
            description=f"缺少必需的列: {', '.join(missing_required)}",
            affected_columns=missing_required
        ))
    
    duplicate_order_ids = df[df.duplicated("order_id")]["order_id"].tolist() if "order_id" in df.columns else []
    if duplicate_order_ids:
        issues.append(DataQualityIssue(
            issue_type="duplicate_order_ids",
            severity="error",
            description=f"存在重复的订单号，共 {len(duplicate_order_ids)} 个",
            affected_rows=len(duplicate_order_ids),
            sample_values=duplicate_order_ids
        ))
    
    for col in ["order_date", "promised_delivery_date", "actual_delivery_date"]:
        if col in df.columns:
            try:
                if df[col].dtype == "object":
                    pd.to_datetime(df[col], errors="raise")
            except (ValueError, TypeError):
                invalid_dates = df[col][pd.to_datetime(df[col], errors="coerce").isna()].tolist()
                issues.append(DataQualityIssue(
                    issue_type="invalid_date_format",
                    severity="error",
                    description=f"列 '{col}' 包含无效的日期格式",
                    affected_rows=len(invalid_dates),
                    affected_columns=[col],
                    sample_values=invalid_dates[:10]
                ))
    
    if all(col in df.columns for col in ["promised_delivery_date", "actual_delivery_date", "on_time"]):
        try:
            promised = pd.to_datetime(df["promised_delivery_date"])
            actual = pd.to_datetime(df["actual_delivery_date"])
            expected_on_time = actual <= promised
            
            mismatch = df[df["on_time"] != expected_on_time]
            if not mismatch.empty:
                issues.append(DataQualityIssue(
                    issue_type="on_time_logic_mismatch",
                    severity="warning",
                    description=f"有 {len(mismatch)} 行数据的 'on_time' 字段与实际配送日期逻辑不一致",
                    affected_rows=len(mismatch),
                    affected_columns=["on_time", "promised_delivery_date", "actual_delivery_date"],
                    sample_values=mismatch["order_id"].tolist()[:10]
                ))
        except Exception:
            pass
    
    if all(col in df.columns for col in ["is_exception", "exception_type", "on_time"]):
        late_but_not_exception = df[
            (df["on_time"] == False) & 
            (df["is_exception"] == False)
        ]
        if not late_but_not_exception.empty:
            issues.append(DataQualityIssue(
                issue_type="late_orders_not_marked_exception",
                severity="warning",
                description=f"有 {len(late_but_not_exception)} 个延迟订单未标记为异常",
                affected_rows=len(late_but_not_exception),
                affected_columns=["is_exception", "on_time"],
                sample_values=late_but_not_exception["order_id"].tolist()[:10]
            ))
        
        exception_without_type = df[
            (df["is_exception"] == True) & 
            (df["exception_type"].isna() | (df["exception_type"] == ""))
        ]
        if not exception_without_type.empty:
            issues.append(DataQualityIssue(
                issue_type="exception_without_type",
                severity="warning",
                description=f"有 {len(exception_without_type)} 个异常订单缺少异常类型",
                affected_rows=len(exception_without_type),
                affected_columns=["exception_type"],
                sample_values=exception_without_type["order_id"].tolist()[:10]
            ))
    
    for col in ["order_value", "items_count"]:
        if col in df.columns:
            negative = df[df[col] < 0]
            if not negative.empty:
                issues.append(DataQualityIssue(
                    issue_type=f"negative_{col}",
                    severity="error",
                    description=f"列 '{col}' 包含负值，这在业务逻辑中是无效的",
                    affected_rows=len(negative),
                    affected_columns=[col],
                    sample_values=negative[col].tolist()[:10]
                ))
            
            zero = df[df[col] == 0]
            if not zero.empty:
                issues.append(DataQualityIssue(
                    issue_type=f"zero_{col}",
                    severity="info",
                    description=f"列 '{col}' 包含 {len(zero)} 个零值，请确认是否合理",
                    affected_rows=len(zero),
                    affected_columns=[col]
                ))
    
    for col in ["order_id", "order_date", "warehouse", "carrier"]:
        if col in df.columns:
            missing = df[df[col].isna() | (df[col].astype(str) == "")]
            if not missing.empty:
                issues.append(DataQualityIssue(
                    issue_type=f"missing_{col}",
                    severity="warning",
                    description=f"列 '{col}' 包含 {len(missing)} 个空值或缺失值",
                    affected_rows=len(missing),
                    affected_columns=[col],
                    sample_values=missing.index.tolist()[:10]
                ))
    
    if all(col in df.columns for col in ["order_date", "promised_delivery_date", "actual_delivery_date"]):
        try:
            order_dates = pd.to_datetime(df["order_date"])
            promised_dates = pd.to_datetime(df["promised_delivery_date"])
            actual_dates = pd.to_datetime(df["actual_delivery_date"])
            
            promised_before_order = df[promised_dates < order_dates]
            if not promised_before_order.empty:
                issues.append(DataQualityIssue(
                    issue_type="promised_date_before_order",
                    severity="error",
                    description=f"有 {len(promised_before_order)} 个订单的承诺配送日期早于下单日期",
                    affected_rows=len(promised_before_order),
                    affected_columns=["promised_delivery_date", "order_date"],
                    sample_values=promised_before_order["order_id"].tolist()[:10]
                ))
            
            actual_before_order = df[actual_dates < order_dates]
            if not actual_before_order.empty:
                issues.append(DataQualityIssue(
                    issue_type="actual_date_before_order",
                    severity="error",
                    description=f"有 {len(actual_before_order)} 个订单的实际配送日期早于下单日期",
                    affected_rows=len(actual_before_order),
                    affected_columns=["actual_delivery_date", "order_date"],
                    sample_values=actual_before_order["order_id"].tolist()[:10]
                ))
        except Exception:
            pass
    
    errors = [i for i in issues if i.severity == "error"]
    warnings = [i for i in issues if i.severity == "warning"]
    infos = [i for i in issues if i.severity == "info"]
    
    if "order_date" in df.columns:
        try:
            dates = pd.to_datetime(df["order_date"])
            stats["date_range"] = {
                "min": dates.min().strftime("%Y-%m-%d"),
                "max": dates.max().strftime("%Y-%m-%d")
            }
            stats["days_covered"] = (dates.max() - dates.min()).days + 1
        except Exception:
            pass
    
    if "warehouse" in df.columns:
        stats["warehouses"] = df["warehouse"].nunique()
        stats["warehouse_list"] = sorted(df["warehouse"].dropna().unique().tolist())
    
    if "carrier" in df.columns:
        stats["carriers"] = df["carrier"].nunique()
        stats["carrier_list"] = sorted(df["carrier"].dropna().unique().tolist())
    
    if "on_time" in df.columns:
        on_time_count = df["on_time"].sum()
        stats["on_time_rate"] = round(on_time_count / len(df) * 100, 2)
        stats["on_time_orders"] = int(on_time_count)
        stats["late_orders"] = len(df) - int(on_time_count)
    
    if "is_exception" in df.columns:
        exception_count = df["is_exception"].sum()
        stats["exception_rate"] = round(exception_count / len(df) * 100, 2)
        stats["exception_orders"] = int(exception_count)
    
    return {
        "passed": len(errors) == 0,
        "stats": stats,
        "issues": [i.to_dict() for i in issues],
        "summary": {
            "errors": len(errors),
            "warnings": len(warnings),
            "infos": len(infos)
        }
    }


def format_quality_report(report: Dict[str, Any]) -> str:
    lines = []
    lines.append("=" * 70)
    lines.append("数据质量检查报告")
    lines.append("=" * 70)
    
    lines.append(f"\n【总体状态】: {'通过' if report['passed'] else '存在错误'}")
    lines.append(f"  错误数: {report['summary']['errors']}")
    lines.append(f"  警告数: {report['summary']['warnings']}")
    lines.append(f"  信息数: {report['summary']['infos']}")
    
    stats = report["stats"]
    if stats:
        lines.append("\n【基本统计】")
        if "total_rows" in stats:
            lines.append(f"  总数据行数: {stats['total_rows']}")
        if "total_columns" in stats:
            lines.append(f"  总列数: {stats['total_columns']}")
        if "date_range" in stats:
            lines.append(f"  日期范围: {stats['date_range']['min']} 至 {stats['date_range']['max']}")
            lines.append(f"  覆盖天数: {stats.get('days_covered', 'N/A')}")
        if "warehouses" in stats:
            lines.append(f"  仓库数量: {stats['warehouses']}")
        if "carriers" in stats:
            lines.append(f"  承运商数量: {stats['carriers']}")
        if "on_time_rate" in stats:
            lines.append(f"  准时率: {stats['on_time_rate']}% ({stats['on_time_orders']}/{stats['total_rows']})")
        if "exception_rate" in stats:
            lines.append(f"  异常率: {stats['exception_rate']}% ({stats['exception_orders']}/{stats['total_rows']})")
    
    issues = report["issues"]
    if issues:
        lines.append("\n【问题详情】")
        
        for idx, issue in enumerate(issues, 1):
            severity_marker = {
                "error": "[错误]",
                "warning": "[警告]",
                "info": "[信息]"
            }.get(issue["severity"], "[未知]")
            
            lines.append(f"\n  {idx}. {severity_marker} {issue['issue_type']}")
            lines.append(f"     描述: {issue['description']}")
            if issue["affected_rows"] > 0:
                lines.append(f"     影响行数: {issue['affected_rows']}")
            if issue["affected_columns"]:
                lines.append(f"     影响列: {', '.join(issue['affected_columns'])}")
            if issue["sample_values"]:
                lines.append(f"     示例: {issue['sample_values']}")
    else:
        lines.append("\n【问题详情】: 未发现任何问题")
    
    lines.append("\n" + "=" * 70)
    lines.append("报告结束")
    lines.append("=" * 70)
    
    return "\n".join(lines)
