#!/usr/bin/env python
"""验证修复效果的测试脚本"""

from app.services import (
    allocate_order,
    rollback_allocation,
    record_audit,
    IdempotencyStatus,
    idempotency_store,
    inventory_store,
    audit_store
)


def clear_stores():
    """清空所有存储"""
    idempotency_store._records.clear()
    inventory_store._locks.clear()
    audit_store._records.clear()


def test_1_duplicate_allocation_prevention():
    """测试1: 防止重复锁库存"""
    print("\n" + "="*60)
    print("测试1: 防止重复锁库存 (幂等性机制)")
    print("="*60)
    
    clear_stores()
    
    payload = {
        "order_id": "ORDER-001",
        "idempotency_key": "test-key-001",
        "sku": "PRODUCT-A",
        "quantity": 5
    }
    
    print(f"\n[第一次调用] 分配订单: {payload['order_id']}")
    result1 = allocate_order(payload)
    print(f"  结果状态: {result1['status']}")
    print(f"  库存锁定: {result1.get('inventory_locked', False)}")
    print(f"  版本号: {result1['version']}")
    
    assert result1["status"] == "queued", f"期望 'queued', 实际 '{result1['status']}'"
    assert result1["inventory_locked"] == True
    
    active_locks = inventory_store.get_active_locks("ORDER-001")
    print(f"  当前活动锁数量: {len(active_locks)}")
    assert len(active_locks) == 1
    
    print(f"\n[第二次调用] 重复请求 (相同 idempotency_key)")
    result2 = allocate_order(payload)
    print(f"  结果状态: {result2['status']}")
    print(f"  消息: {result2.get('message', 'N/A')}")
    
    assert result2["status"] == "duplicate", f"期望 'duplicate', 实际 '{result2['status']}'"
    
    active_locks_after = inventory_store.get_active_locks("ORDER-001")
    print(f"  当前活动锁数量: {len(active_locks_after)}")
    assert len(active_locks_after) == 1, "库存不应该被重复锁定"
    
    print("\n✓ 测试1 通过: 重复请求不会重复锁库存")


def test_2_audit_version_correctness():
    """测试2: 审计记录版本正确性"""
    print("\n" + "="*60)
    print("测试2: 审计记录版本关联正确性")
    print("="*60)
    
    clear_stores()
    
    allocate_payload = {
        "order_id": "ORDER-002",
        "idempotency_key": "test-key-002",
        "sku": "PRODUCT-B",
        "quantity": 3
    }
    
    print(f"\n[分配操作] 订单: {allocate_payload['order_id']}")
    allocate_result = allocate_order(allocate_payload)
    print(f"  分配状态: {allocate_result['status']}")
    print(f"  分配版本: {allocate_result['version']}")
    assert allocate_result["version"] == 1
    
    rollback_payload = {
        "order_id": "ORDER-002",
        "idempotency_key": "test-key-002",
        "sku": "PRODUCT-B"
    }
    
    print(f"\n[回滚操作] 订单: {rollback_payload['order_id']}")
    rollback_result = rollback_allocation(rollback_payload)
    print(f"  回滚状态: {rollback_result['status']}")
    print(f"  回滚版本: {rollback_result['version']}")
    print(f"  原始版本: {rollback_result['original_version']}")
    
    assert rollback_result["version"] == 2, f"期望版本 2, 实际 {rollback_result['version']}"
    assert rollback_result["original_version"] == 1
    
    print(f"\n[审计记录检查]")
    audit_records = audit_store.get_by_idempotency_key("test-key-002")
    print(f"  总审计记录数: {len(audit_records)}")
    
    allocate_events = []
    rollback_events = []
    
    for record in audit_records:
        print(f"    - 事件: {record.event:25} 版本: {record.version}")
        if "allocation" in record.event or "inventory_locked" in record.event:
            allocate_events.append(record)
        elif "rollback" in record.event or "inventory_released" in record.event:
            rollback_events.append(record)
    
    print(f"\n  分配相关事件数: {len(allocate_events)}")
    print(f"  回滚相关事件数: {len(rollback_events)}")
    
    for event in allocate_events:
        assert event.version == 1, f"分配事件 '{event.event}' 版本应为 1, 实际为 {event.version}"
        print(f"    ✓ {event.event}: 版本 {event.version} 正确")
    
    for event in rollback_events:
        assert event.version == 2, f"回滚事件 '{event.event}' 版本应为 2, 实际为 {event.version}"
        print(f"    ✓ {event.event}: 版本 {event.version} 正确")
    
    inventory_released = [r for r in audit_records if r.event == "inventory_released"]
    if inventory_released:
        released_record = inventory_released[0]
        assert released_record.details is not None
        assert released_record.details.get("released_from_version") == 1
        print(f"\n  ✓ inventory_released 记录引用了原始版本 (released_from_version: 1)")
    
    print("\n✓ 测试2 通过: 审计记录关联到正确的版本")


def test_3_backward_compatibility():
    """测试3: 向后兼容性"""
    print("\n" + "="*60)
    print("测试3: 向后兼容性")
    print("="*60)
    
    clear_stores()
    
    print(f"\n[测试] 不带 idempotency_key 的调用")
    result = allocate_order({"order_id": "ORDER-003"})
    print(f"  状态: {result['status']}")
    print(f"  自动生成的 idempotency_key: {result.get('idempotency_key', 'N/A')}")
    
    assert result["status"] == "queued"
    assert "idempotency_key" in result
    
    print(f"\n[测试] 原有 record_audit 函数兼容性")
    audit_result = record_audit("test_event", "entity-123")
    print(f"  事件: {audit_result['event']}")
    print(f"  实体ID: {audit_result['entity_id']}")
    print(f"  版本: {audit_result['version']}")
    
    assert audit_result["event"] == "test_event"
    assert audit_result["entity_id"] == "entity-123"
    assert audit_result["version"] == 1
    
    print("\n✓ 测试3 通过: 保持向后兼容")


def test_4_rollback_idempotency():
    """测试4: 回滚操作的幂等性"""
    print("\n" + "="*60)
    print("测试4: 回滚操作的幂等性")
    print("="*60)
    
    clear_stores()
    
    allocate_payload = {
        "order_id": "ORDER-004",
        "idempotency_key": "test-key-004",
        "sku": "PRODUCT-D",
        "quantity": 2
    }
    
    allocate_order(allocate_payload)
    
    rollback_payload = {
        "order_id": "ORDER-004",
        "idempotency_key": "test-key-004",
        "sku": "PRODUCT-D"
    }
    
    print(f"\n[第一次回滚]")
    result1 = rollback_allocation(rollback_payload)
    print(f"  状态: {result1['status']}")
    assert result1["status"] == "rolled_back"
    
    print(f"\n[第二次回滚] (重复调用)")
    result2 = rollback_allocation(rollback_payload)
    print(f"  状态: {result2['status']}")
    print(f"  消息: {result2.get('message', 'N/A')}")
    
    assert result2["status"] == "already_rolled_back"
    
    print("\n✓ 测试4 通过: 回滚操作也具备幂等性")


def main():
    """运行所有测试"""
    print("="*60)
    print("MeridianOps Core API - 修复验证测试")
    print("="*60)
    print(f"\n修复的问题:")
    print("  1. 同一个分配 webhook 重试时会重复锁库存")
    print("  2. 回滚后审计记录关联到错误版本")
    
    test_1_duplicate_allocation_prevention()
    test_2_audit_version_correctness()
    test_3_backward_compatibility()
    test_4_rollback_idempotency()
    
    print("\n" + "="*60)
    print("所有测试通过! ✓")
    print("="*60)


if __name__ == "__main__":
    main()
