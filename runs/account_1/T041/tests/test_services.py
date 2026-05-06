from app.services import (
    allocate_order,
    record_audit,
    init_capacity,
    init_carrier_quota,
    create_reservation,
    release_reservation,
    get_reservation,
    get_capacity_status
)


def test_allocate_order_default_state():
    assert allocate_order({"order_id": "O-1"})["status"] == "queued"


def test_record_audit_version():
    assert record_audit("created", "O-1")["version"] is not None


def test_capacity_reservation_cycle():
    # 初始化测试数据
    warehouse_id = "WH-001"
    carrier_id = "CAR-001"
    order_id = "ORD-001"
    
    init_capacity(warehouse_id, 100)
    init_carrier_quota(carrier_id, 50)
    
    # 测试创建预约
    result = create_reservation(
        order_id=order_id,
        warehouse_id=warehouse_id,
        timeslot="2026-05-06-AM",
        carrier_id=carrier_id,
        quantity=30
    )
    assert result["status"] == "success"
    assert result["reservation"]["status"] == "active"
    
    # 测试获取预约
    reservation = get_reservation(order_id)
    assert reservation is not None
    assert reservation["quantity"] == 30
    
    # 测试容量状态
    status = get_capacity_status(warehouse_id, carrier_id)
    assert status["warehouse"]["used"] == 30
    assert status["carrier"]["used"] == 30
    
    # 测试超卖保护
    oversell_result = create_reservation(
        order_id="ORD-002",
        warehouse_id=warehouse_id,
        timeslot="2026-05-06-AM",
        carrier_id=carrier_id,
        quantity=60
    )
    assert "error" in oversell_result
    assert oversell_result["code"] == "INSUFFICIENT_CARRIER_QUOTA"
    
    # 测试释放预约
    release_result = release_reservation(order_id)
    assert release_result["status"] == "success"
    assert release_result["reservation"]["status"] == "released"
    
    # 验证容量已释放
    final_status = get_capacity_status(warehouse_id, carrier_id)
    assert final_status["warehouse"]["used"] == 0
    assert final_status["carrier"]["used"] == 0
