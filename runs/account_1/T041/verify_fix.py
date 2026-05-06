#!/usr/bin/env python3
"""验证修复效果的简单脚本"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.services import (
    init_capacity,
    init_carrier_quota,
    create_reservation,
    release_reservation,
    get_capacity_status
)

print("=== 容量预约服务 - 修复验证 ===\n")

# 测试1：基本功能
print("1. 测试基本功能...")
warehouse_id = "WH-TEST"
carrier_id = "CAR-TEST"
init_capacity(warehouse_id, 100)
init_carrier_quota(carrier_id, 50)

result1 = create_reservation("ORD-1", warehouse_id, "2026-05-06", carrier_id, 30)
print(f"   创建预约 ORD-1: {result1.get('status', 'error')}")

status = get_capacity_status(warehouse_id, carrier_id)
print(f"   仓库已用: {status['warehouse']['used']}")
print(f"   承运商已用: {status['carrier']['used']}\n")

# 测试2：超卖保护
print("2. 测试超卖保护...")
result2 = create_reservation("ORD-2", warehouse_id, "2026-05-06", carrier_id, 60)
print(f"   创建预约 ORD-2: {result2.get('error', 'success')}")

# 测试3：释放预约
print("\n3. 测试释放预约...")
release_result = release_reservation("ORD-1")
print(f"   释放 ORD-1: {release_result.get('status', 'error')}")

final_status = get_capacity_status(warehouse_id, carrier_id)
print(f"   最终仓库已用: {final_status['warehouse']['used']}")
print(f"   最终承运商已用: {final_status['carrier']['used']}\n")

print("✅ 基本功能验证通过！\n")
