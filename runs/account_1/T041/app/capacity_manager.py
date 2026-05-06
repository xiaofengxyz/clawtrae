from typing import Dict
from enum import Enum


class ReservationStatus(Enum):
    ACTIVE = "active"
    RELEASED = "released"


_warehouse_capacity: Dict[str, int] = {}
_carrier_quota: Dict[str, int] = {}
_reservations: Dict[str, dict] = {}


def init_warehouse_capacity(warehouse_id: str, capacity: int) -> None:
    """初始化仓库容量"""
    _warehouse_capacity[warehouse_id] = capacity


def init_carrier_quota(carrier_id: str, quota: int) -> None:
    """初始化承运商配额"""
    _carrier_quota[carrier_id] = quota


def get_used_warehouse_capacity(warehouse_id: str) -> int:
    """获取仓库已使用的容量"""
    used = 0
    for res in _reservations.values():
        if res["warehouse_id"] == warehouse_id and res["status"] == ReservationStatus.ACTIVE.value:
            used += res["quantity"]
    return used


def get_used_carrier_quota(carrier_id: str) -> int:
    """获取承运商已使用的配额"""
    used = 0
    for res in _reservations.values():
        if res["carrier_id"] == carrier_id and res["status"] == ReservationStatus.ACTIVE.value:
            used += res["quantity"]
    return used


def has_sufficient_capacity(warehouse_id: str, carrier_id: str, quantity: int) -> tuple[bool, str]:
    """检查是否有足够的容量"""
    if warehouse_id not in _warehouse_capacity:
        return False, "WAREHOUSE_NOT_FOUND"
    
    if carrier_id not in _carrier_quota:
        return False, "CARRIER_NOT_FOUND"
    
    used_warehouse = get_used_warehouse_capacity(warehouse_id)
    if used_warehouse + quantity > _warehouse_capacity[warehouse_id]:
        return False, "INSUFFICIENT_WAREHOUSE_CAPACITY"
    
    used_carrier = get_used_carrier_quota(carrier_id)
    if used_carrier + quantity > _carrier_quota[carrier_id]:
        return False, "INSUFFICIENT_CARRIER_QUOTA"
    
    return True, ""


def get_capacity_status(warehouse_id: str, carrier_id: str) -> dict:
    """获取容量状态"""
    warehouse_total = _warehouse_capacity.get(warehouse_id, 0)
    warehouse_used = get_used_warehouse_capacity(warehouse_id)
    carrier_total = _carrier_quota.get(carrier_id, 0)
    carrier_used = get_used_carrier_quota(carrier_id)
    
    return {
        "warehouse": {
            "total": warehouse_total,
            "used": warehouse_used,
            "available": warehouse_total - warehouse_used
        },
        "carrier": {
            "total": carrier_total,
            "used": carrier_used,
            "available": carrier_total - carrier_used
        }
    }


def get_reservation(order_id: str) -> dict:
    """获取预约信息"""
    return _reservations.get(order_id)


def add_reservation(order_id: str, reservation: dict) -> None:
    """添加预约"""
    _reservations[order_id] = reservation


def update_reservation(order_id: str, update_data: dict) -> None:
    """更新预约"""
    if order_id in _reservations:
        _reservations[order_id].update(update_data)


def clear_reservations() -> None:
    """清空所有预约（仅用于测试）"""
    _reservations.clear()
