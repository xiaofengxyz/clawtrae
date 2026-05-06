from datetime import datetime
from app.capacity_manager import (
    init_warehouse_capacity,
    init_carrier_quota,
    get_used_warehouse_capacity,
    get_used_carrier_quota,
    has_sufficient_capacity,
    clear_reservations,
    ReservationStatus,
    _warehouse_capacity as _wm,
    _carrier_quota as _cm,
    _reservations as _rm
)
from app.audit_manager import (
    record_audit as _record_audit,
    record_audit_simple,
    clear_audit_logs,
    _audit_logs as _am
)
from app.error_mapper import map_error, success_response
from app.transaction import transactional


# 保持向后兼容的导出
_warehouse_capacity = _wm
_carrier_quota = _cm
_reservations = _rm
_audit_logs = _am


def init_capacity(warehouse_id: str, capacity: int) -> None:
    """初始化仓库容量（向后兼容）"""
    init_warehouse_capacity(warehouse_id, capacity)


def init_carrier_quota(carrier_id: str, quota: int) -> None:
    """初始化承运商配额（向后兼容）"""
    init_carrier_quota(carrier_id, quota)


def get_used_warehouse_capacity(warehouse_id: str) -> int:
    """获取仓库已使用的容量（向后兼容）"""
    return get_used_warehouse_capacity(warehouse_id)


def get_used_carrier_quota(carrier_id: str) -> int:
    """获取承运商已使用的配额（向后兼容）"""
    return get_used_carrier_quota(carrier_id)


@transactional
def create_reservation(
    order_id: str,
    warehouse_id: str,
    timeslot: str,
    carrier_id: str,
    quantity: int
) -> dict:
    """创建容量预约"""
    order_reservation = _reservations.get(order_id)
    if order_reservation and order_reservation["status"] == ReservationStatus.ACTIVE.value:
        return map_error("DUPLICATE_RESERVATION")
    
    has_capacity, error_code = has_sufficient_capacity(warehouse_id, carrier_id, quantity)
    if not has_capacity:
        return map_error(error_code)
    
    reservation = {
        "reservation_id": f"RES-{int(datetime.now().timestamp())}",
        "order_id": order_id,
        "warehouse_id": warehouse_id,
        "timeslot": timeslot,
        "carrier_id": carrier_id,
        "quantity": quantity,
        "status": ReservationStatus.ACTIVE.value,
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat()
    }
    
    _reservations[order_id] = reservation
    _record_audit("RESERVATION_CREATED", order_id, reservation)
    
    return success_response({"reservation": reservation})


@transactional
def release_reservation(order_id: str) -> dict:
    """释放容量预约"""
    if order_id not in _reservations:
        return map_error("RESERVATION_NOT_FOUND")
    
    reservation = _reservations[order_id]
    if reservation["status"] == ReservationStatus.RELEASED.value:
        return map_error("RESERVATION_ALREADY_RELEASED")
    
    reservation["status"] = ReservationStatus.RELEASED.value
    reservation["updated_at"] = datetime.now().isoformat()
    
    _record_audit("RESERVATION_RELEASED", order_id, reservation)
    
    return success_response({"reservation": reservation})


def get_reservation(order_id: str) -> dict:
    """获取预约信息"""
    return _reservations.get(order_id)


def get_capacity_status(warehouse_id: str, carrier_id: str) -> dict:
    """获取容量状态"""
    warehouse_total = _warehouse_capacity.get(warehouse_id, 0)
    warehouse_used = 0
    for res in _reservations.values():
        if res["warehouse_id"] == warehouse_id and res["status"] == ReservationStatus.ACTIVE.value:
            warehouse_used += res["quantity"]
    
    carrier_total = _carrier_quota.get(carrier_id, 0)
    carrier_used = 0
    for res in _reservations.values():
        if res["carrier_id"] == carrier_id and res["status"] == ReservationStatus.ACTIVE.value:
            carrier_used += res["quantity"]
    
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


def record_audit(event: str, entity_id: str) -> dict:
    """保持现有审计记录函数（向后兼容）"""
    return record_audit_simple(event, entity_id)


def allocate_order(payload: dict) -> dict:
    """保持现有函数（向后兼容）"""
    return {"status": "queued", **payload}
