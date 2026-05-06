#!/usr/bin/env python
"""快速验证测试"""

import sys
import traceback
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
    idempotency_store._records.clear()
    inventory_store._locks.clear()
    audit_store._records.clear()


def test_basic_allocate():
    """测试基础分配"""
    print("测试1: 基础分配...", end=" ")
    clear_stores()
    try:
        result = allocate_order({"order_id": "TEST-001", "idempotency_key": "key-001"})
        assert result["status"] == "queued"
        assert result["version"] == 1
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_duplicate_allocate():
    """测试重复分配"""
    print("测试2: 重复分配...", end=" ")
    clear_stores()
    try:
        payload = {"order_id": "TEST-002", "idempotency_key": "key-002", "sku": "SKU-002", "quantity": 2}
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        
        result2 = allocate_order(payload)
        assert result2["status"] == "duplicate"
        
        active_locks = inventory_store.get_active_locks("TEST-002")
        assert len(active_locks) == 1
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_rollback():
    """测试回滚"""
    print("测试3: 回滚操作...", end=" ")
    clear_stores()
    try:
        allocate_payload = {"order_id": "TEST-003", "idempotency_key": "key-003", "sku": "SKU-003", "quantity": 1}
        rollback_payload = {"order_id": "TEST-003", "idempotency_key": "key-003", "sku": "SKU-003"}
        
        result1 = allocate_order(allocate_payload)
        assert result1["status"] == "queued"
        assert result1["version"] == 1
        
        active_locks_before = inventory_store.get_active_locks("TEST-003")
        assert len(active_locks_before) == 1
        
        result2 = rollback_allocation(rollback_payload)
        assert result2["status"] == "rolled_back"
        assert result2["version"] == 2
        assert result2["original_version"] == 1
        
        active_locks_after = inventory_store.get_active_locks("TEST-003")
        assert len(active_locks_after) == 0
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_failed_allocation_retry():
    """测试失败后重试"""
    print("测试4: 失败后重试...", end=" ")
    clear_stores()
    try:
        payload = {"order_id": "TEST-004", "idempotency_key": "key-004", "sku": "SKU-004", "quantity": 1}
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        assert result1["version"] == 1
        
        inventory_store.release("TEST-004", "SKU-004")
        idempotency_store.update_status("key-004", IdempotencyStatus.FAILED, error="模拟失败")
        
        result2 = allocate_order(payload)
        assert result2["status"] == "queued"
        assert result2["version"] == 2
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_version_chain():
    """测试版本链"""
    print("测试5: 版本链...", end=" ")
    clear_stores()
    try:
        allocate_payload = {"order_id": "TEST-005", "idempotency_key": "key-005", "sku": "SKU-005", "quantity": 1}
        rollback_payload = {"order_id": "TEST-005", "idempotency_key": "key-005", "sku": "SKU-005"}
        
        result1 = allocate_order(allocate_payload)
        assert result1["version"] == 1
        
        result2 = rollback_allocation(rollback_payload)
        assert result2["version"] == 2
        
        result3 = allocate_order(allocate_payload)
        assert result3["version"] == 3
        
        audit_records = audit_store.get_by_idempotency_key("key-005")
        versions = sorted(set([r.version for r in audit_records]))
        assert versions == [1, 2, 3]
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_concurrent_allocate():
    """测试并发分配"""
    print("测试6: 并发分配...", end=" ")
    clear_stores()
    try:
        import threading
        from concurrent.futures import ThreadPoolExecutor, as_completed
        
        payload = {"order_id": "TEST-006", "idempotency_key": "key-006", "sku": "SKU-006", "quantity": 10}
        
        results = []
        results_lock = threading.Lock()
        
        def allocate_once():
            result = allocate_order(payload.copy())
            with results_lock:
                results.append(result)
            return result
        
        num_threads = 10
        with ThreadPoolExecutor(max_workers=num_threads) as executor:
            futures = [executor.submit(allocate_once) for _ in range(num_threads)]
            for future in as_completed(futures):
                future.result()
        
        queued_results = [r for r in results if r.get("status") == "queued"]
        duplicate_results = [r for r in results if r.get("status") == "duplicate"]
        
        assert len(queued_results) == 1, f"期望 1 个 queued，实际 {len(queued_results)}"
        assert len(duplicate_results) == num_threads - 1
        
        active_locks = inventory_store.get_active_locks("TEST-006")
        assert len(active_locks) == 1
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_celery_retry_simulation():
    """测试 Celery 重试模拟"""
    print("测试7: Celery 重试模拟...", end=" ")
    clear_stores()
    try:
        order_id = "TEST-007"
        idempotency_key = "key-007"
        sku = "SKU-007"
        
        payload = {"order_id": order_id, "idempotency_key": idempotency_key, "sku": sku, "quantity": 3}
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        assert result1["version"] == 1
        
        inventory_store.release(order_id, sku)
        idempotency_store.update_status(idempotency_key, IdempotencyStatus.FAILED, error="模拟 Celery 任务失败")
        
        result2 = allocate_order(payload)
        assert result2["status"] == "queued"
        assert result2["version"] == 2
        
        record = idempotency_store.get(idempotency_key)
        assert record.status == IdempotencyStatus.COMPLETED
        assert record.version == 2
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_audit_version_reference():
    """测试审计版本引用"""
    print("测试8: 审计版本引用...", end=" ")
    clear_stores()
    try:
        allocate_payload = {"order_id": "TEST-008", "idempotency_key": "key-008", "sku": "SKU-008", "quantity": 1}
        rollback_payload = {"order_id": "TEST-008", "idempotency_key": "key-008", "sku": "SKU-008"}
        
        allocate_order(allocate_payload)
        rollback_allocation(rollback_payload)
        
        audit_records = audit_store.get_by_idempotency_key("key-008")
        
        inventory_released = [r for r in audit_records if r.event == "inventory_released"]
        assert len(inventory_released) == 1
        assert inventory_released[0].details.get("released_from_version") == 1
        
        rollback_started = [r for r in audit_records if r.event == "rollback_started"]
        assert len(rollback_started) == 1
        assert rollback_started[0].details.get("original_version") == 1
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_edge_cases():
    """测试边界情况"""
    print("测试9: 边界情况...", end=" ")
    clear_stores()
    try:
        result1 = allocate_order({"sku": "SKU-009", "quantity": 1})
        assert result1["status"] == "error"
        assert "order_id is required" in result1["error"]
        
        result2 = rollback_allocation({"order_id": "TEST-009", "sku": "SKU-009"})
        assert result2["status"] == "error"
        assert "idempotency_key is required" in result2["error"]
        
        result3 = rollback_allocation({"order_id": "TEST-009", "idempotency_key": "non-existent-key"})
        assert result3["status"] == "error"
        assert "No allocation found" in result3["error"]
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def test_multiple_sku_locks():
    """测试多 SKU 锁独立性"""
    print("测试10: 多 SKU 锁独立性...", end=" ")
    clear_stores()
    try:
        order_id = "TEST-010"
        
        inventory_store.lock(order_id, "SKU-A", 1)
        inventory_store.lock(order_id, "SKU-B", 2)
        inventory_store.lock(order_id, "SKU-C", 3)
        
        active_locks = inventory_store.get_active_locks(order_id)
        assert len(active_locks) == 3
        assert "SKU-A" in active_locks
        assert "SKU-B" in active_locks
        assert "SKU-C" in active_locks
        
        inventory_store.release(order_id, "SKU-B")
        
        active_locks_after = inventory_store.get_active_locks(order_id)
        assert len(active_locks_after) == 2
        assert "SKU-A" in active_locks_after
        assert "SKU-C" in active_locks_after
        assert "SKU-B" not in active_locks_after
        
        print("✓ 通过")
        return True
    except Exception as e:
        print(f"✗ 失败: {e}")
        traceback.print_exc()
        return False


def main():
    print("="*60)
    print("并发与幂等测试 - 快速验证")
    print("="*60)
    print()
    
    tests = [
        test_basic_allocate,
        test_duplicate_allocate,
        test_rollback,
        test_failed_allocation_retry,
        test_version_chain,
        test_concurrent_allocate,
        test_celery_retry_simulation,
        test_audit_version_reference,
        test_edge_cases,
        test_multiple_sku_locks,
    ]
    
    results = []
    for test in tests:
        success = test()
        results.append(success)
    
    print()
    print("="*60)
    print("测试结果汇总")
    print("="*60)
    
    passed = sum(results)
    failed = len(results) - passed
    
    print(f"\n总计: {len(results)} 个测试")
    print(f"  通过: {passed}")
    print(f"  失败: {failed}")
    
    if failed == 0:
        print("\n" + "="*60)
        print("所有测试通过! ✓")
        print("="*60)
        return 0
    else:
        print("\n" + "="*60)
        print(f"有 {failed} 个测试失败! ✗")
        print("="*60)
        return 1


if __name__ == "__main__":
    sys.exit(main())