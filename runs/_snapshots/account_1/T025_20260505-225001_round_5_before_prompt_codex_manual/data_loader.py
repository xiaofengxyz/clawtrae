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
