#!/usr/bin/env python3
"""演示容量预约服务功能"""

from app.services import (
    init_capacity,
    init_carrier_quota,
    create_reservation,
    release_reservation,
    get_reservation,
    get_capacity_status,
    allocate_order,
    record_audit
)

print("=== MeridianOps 容量预约服务演示 ===\n")

# 1. 初始化数据
print("1. 初始化仓库和承运商容量...")
warehouse_id = "WH-001"
carrier_id = "CAR-001"
init_capacity(warehouse_id, 100)
init_carrier_quota(carrier_id, 50)
print(f"   仓库 {warehouse_id} 容量: 100")
print(f"   承运商 {carrier_id} 配额: 50\n")

# 2. 检查初始容量状态
print("2. 检查初始容量状态...")
status = get_capacity_status(warehouse_id, carrier_id)
print(f"   仓库: 总量 {status['warehouse']['total']}, 已用 {status['warehouse']['used']}, 可用 {status['warehouse']['available']}")
print(f"   承运商: 总量 {status['carrier']['total']}, 已用 {status['carrier']['used']}, 可用 {status['carrier']['available']}\n")

# 3. 创建预约
print("3. 创建订单 ORD-001 的容量预约...")
result = create_reservation(
    order_id="ORD-001",
    warehouse_id=warehouse_id,
    timeslot="2026-05-06-AM",
    carrier_id=carrier_id,
    quantity=30
)
print(f"   结果: {result}")

# 4. 检查容量状态
print("\n4. 检查预约后的容量状态...")
status = get_capacity_status(warehouse_id, carrier_id)
print(f"   仓库: 总量 {status['warehouse']['total']}, 已用 {status['warehouse']['used']}, 可用 {status['warehouse']['available']}")
print(f"   承运商: 总量 {status['carrier']['total']}, 已用 {status['carrier']['used']}, 可用 {status['carrier']['available']}\n")

# 5. 尝试超卖
print("5. 测试超卖保护 (尝试预约 60 单位)...")
oversell_result = create_reservation(
    order_id="ORD-002",
    warehouse_id=warehouse_id,
    timeslot="2026-05-06-AM",
    carrier_id=carrier_id,
    quantity=60
)
print(f"   结果: {oversell_result}\n")

# 6. 释放预约
print("6. 释放 ORD-001 的预约...")
release_result = release_reservation("ORD-001")
print(f"   结果: {release_result}\n")

# 7. 检查最终状态
print("7. 检查释放后的容量状态...")
status = get_capacity_status(warehouse_id, carrier_id)
print(f"   仓库: 总量 {status['warehouse']['total']}, 已用 {status['warehouse']['used']}, 可用 {status['warehouse']['available']}")
print(f"   承运商: 总量 {status['carrier']['total']}, 已用 {status['carrier']['used']}, 可用 {status['carrier']['available']}\n")

# 8. 向后兼容性检查
print("8. 验证向后兼容性...")
allocate_result = allocate_order({"order_id": "ORD-003"})
print(f"   allocate_order 函数: {allocate_result}")
audit_result = record_audit("test_event", "test_entity")
print(f"   record_audit 函数: {audit_result}")

print("\n=== 演示完成 ===")
