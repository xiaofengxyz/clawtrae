#!/usr/bin/env python
"""综合并发与幂等测试脚本"""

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
    """清空所有存储"""
    idempotency_store._records.clear()
    inventory_store._locks.clear()
    audit_store._records.clear()


def run_test(test_name, test_func):
    """运行单个测试并报告结果"""
    print(f"\n{'='*60}")
    print(f"测试: {test_name}")
    print(f"{'='*60}")
    
    clear_stores()
    
    try:
        test_func()
        print(f"\n✓ {test_name} 通过")
        return True
    except AssertionError as e:
        print(f"\n✗ {test_name} 失败 (断言错误)")
        print(f"  错误信息: {e}")
        print(f"\n  堆栈追踪:")
        traceback.print_exc()
        return False
    except Exception as e:
        print(f"\n✗ {test_name} 失败 (其他错误)")
        print(f"  错误类型: {type(e).__name__}")
        print(f"  错误信息: {e}")
        print(f"\n  堆栈追踪:")
        traceback.print_exc()
        return False


# ============================================================================
# 并发测试
# ============================================================================

def test_concurrent_allocate_with_same_idempotency_key():
    """测试1: 多线程并发使用相同幂等键请求分配"""
    import threading
    from concurrent.futures import ThreadPoolExecutor, as_completed
    
    payload = {
        "order_id": "CONCURRENT-O-001",
        "idempotency_key": "concurrent-key-001",
        "sku": "CONCURRENT-SKU-001",
        "quantity": 10
    }
    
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
    
    print(f"  - 总请求数: {num_threads}")
    print(f"  - queued 结果数: {len(queued_results)}")
    print(f"  - duplicate 结果数: {len(duplicate_results)}")
    
    assert len(queued_results) == 1, f"期望只有 1 个 queued 结果，实际有 {len(queued_results)} 个"
    assert len(duplicate_results) == num_threads - 1
    
    active_locks = inventory_store.get_active_locks("CONCURRENT-O-001")
    assert len(active_locks) == 1, f"库存锁数量应为 1，实际为 {len(active_locks)}"
    print(f"  - 最终库存锁数量: {len(active_locks)}")


def test_concurrent_allocate_different_keys_no_interference():
    """测试2: 多线程使用不同幂等键请求，互不干扰"""
    import threading
    from concurrent.futures import ThreadPoolExecutor, as_completed
    
    num_orders = 5
    payloads = [
        {
            "order_id": f"CONCURRENT-O-00{i}",
            "idempotency_key": f"concurrent-key-00{i}",
            "sku": f"SKU-{i}",
            "quantity": i
        }
        for i in range(1, num_orders + 1)
    ]
    
    results = []
    results_lock = threading.Lock()
    
    def allocate_with_payload(payload):
        result = allocate_order(payload.copy())
        with results_lock:
            results.append(result)
        return result
    
    with ThreadPoolExecutor(max_workers=num_orders) as executor:
        futures = [executor.submit(allocate_with_payload, p) for p in payloads]
        for future in as_completed(futures):
            future.result()
    
    queued_results = [r for r in results if r.get("status") == "queued"]
    print(f"  - 总请求数: {num_orders}")
    print(f"  - queued 结果数: {len(queued_results)}")
    
    assert len(queued_results) == num_orders
    
    for i in range(1, num_orders + 1):
        order_id = f"CONCURRENT-O-00{i}"
        active_locks = inventory_store.get_active_locks(order_id)
        assert len(active_locks) == 1
    print(f"  - 所有订单都有独立的库存锁")


def test_concurrent_rollback_after_allocation():
    """测试3: 并发回滚已分配的订单"""
    import threading
    from concurrent.futures import ThreadPoolExecutor, as_completed
    
    allocate_payload = {
        "order_id": "CONCURRENT-ROLLBACK-O-001",
        "idempotency_key": "concurrent-rollback-key-001",
        "sku": "ROLLBACK-SKU-001",
        "quantity": 5
    }
    
    allocate_result = allocate_order(allocate_payload)
    assert allocate_result["status"] == "queued"
    
    active_locks_before = inventory_store.get_active_locks("CONCURRENT-ROLLBACK-O-001")
    assert len(active_locks_before) == 1
    print(f"  - 分配后库存锁数量: {len(active_locks_before)}")
    
    rollback_payload = {
        "order_id": "CONCURRENT-ROLLBACK-O-001",
        "idempotency_key": "concurrent-rollback-key-001",
        "sku": "ROLLBACK-SKU-001"
    }
    
    results = []
    results_lock = threading.Lock()
    
    def rollback_once():
        result = rollback_allocation(rollback_payload.copy())
        with results_lock:
            results.append(result)
        return result
    
    num_threads = 8
    with ThreadPoolExecutor(max_workers=num_threads) as executor:
        futures = [executor.submit(rollback_once) for _ in range(num_threads)]
        for future in as_completed(futures):
            future.result()
    
    rolled_back_results = [r for r in results if r.get("status") == "rolled_back"]
    already_rolled_back_results = [r for r in results if r.get("status") == "already_rolled_back"]
    
    print(f"  - 回滚请求数: {num_threads}")
    print(f"  - rolled_back 结果数: {len(rolled_back_results)}")
    print(f"  - already_rolled_back 结果数: {len(already_rolled_back_results)}")
    
    assert len(rolled_back_results) == 1
    assert len(already_rolled_back_results) == num_threads - 1
    
    active_locks_after = inventory_store.get_active_locks("CONCURRENT-ROLLBACK-O-001")
    assert len(active_locks_after) == 0
    print(f"  - 回滚后库存锁数量: {len(active_locks_after)}")


# ============================================================================
# 库存锁回滚测试
# ============================================================================

def test_rollback_nonexistent_allocation():
    """测试4: 回滚不存在的分配"""
    rollback_payload = {
        "order_id": "NONEXISTENT-O-001",
        "idempotency_key": "nonexistent-key-001",
        "sku": "SKU-001"
    }
    
    result = rollback_allocation(rollback_payload)
    print(f"  - 结果状态: {result['status']}")
    print(f"  - 错误信息: {result.get('error', 'N/A')}")
    
    assert result["status"] == "error"
    assert "No allocation found" in result["error"]


def test_rollback_without_idempotency_key():
    """测试5: 回滚必须提供幂等键"""
    rollback_payload = {
        "order_id": "O-001",
        "sku": "SKU-001"
    }
    
    result = rollback_allocation(rollback_payload)
    print(f"  - 结果状态: {result['status']}")
    print(f"  - 错误信息: {result.get('error', 'N/A')}")
    
    assert result["status"] == "error"
    assert "idempotency_key is required" in result["error"]


def test_rollback_already_rolled_back():
    """测试6: 回滚已回滚的分配"""
    allocate_payload = {
        "order_id": "ROLLBACK-TEST-O-001",
        "idempotency_key": "rollback-test-key-001",
        "sku": "ROLLBACK-SKU-001",
        "quantity": 2
    }
    
    allocate_result = allocate_order(allocate_payload)
    assert allocate_result["status"] == "queued"
    print(f"  - 分配状态: {allocate_result['status']}")
    
    rollback_payload = {
        "order_id": "ROLLBACK-TEST-O-001",
        "idempotency_key": "rollback-test-key-001",
        "sku": "ROLLBACK-SKU-001"
    }
    
    result1 = rollback_allocation(rollback_payload)
    assert result1["status"] == "rolled_back"
    print(f"  - 第一次回滚状态: {result1['status']}")
    
    result2 = rollback_allocation(rollback_payload)
    assert result2["status"] == "already_rolled_back"
    print(f"  - 第二次回滚状态: {result2['status']}")
    print(f"  - 消息: {result2['message']}")


def test_rollback_releases_inventory():
    """测试7: 回滚正确释放库存锁"""
    allocate_payload = {
        "order_id": "RELEASE-TEST-O-001",
        "idempotency_key": "release-test-key-001",
        "sku": "RELEASE-SKU-001",
        "quantity": 3
    }
    
    allocate_order(allocate_payload)
    
    active_locks_before = inventory_store.get_active_locks("RELEASE-TEST-O-001")
    assert len(active_locks_before) == 1
    print(f"  - 回滚前库存锁数量: {len(active_locks_before)}")
    
    rollback_payload = {
        "order_id": "RELEASE-TEST-O-001",
        "idempotency_key": "release-test-key-001",
        "sku": "RELEASE-SKU-001"
    }
    
    rollback_allocation(rollback_payload)
    
    active_locks_after = inventory_store.get_active_locks("RELEASE-TEST-O-001")
    assert len(active_locks_after) == 0
    print(f"  - 回滚后库存锁数量: {len(active_locks_after)}")
    
    audit_records = audit_store.get_by_idempotency_key("release-test-key-001")
    inventory_released = [r for r in audit_records if r.event == "inventory_released"]
    assert len(inventory_released) == 1
    print(f"  - 审计记录中有 inventory_released 事件")


def test_rollback_without_active_lock():
    """测试8: 回滚时库存已被释放"""
    allocate_payload = {
        "order_id": "NO-LOCK-ROLLBACK-O-001",
        "idempotency_key": "no-lock-rollback-key-001",
        "sku": "NO-LOCK-SKU-001",
        "quantity": 1
    }
    
    allocate_order(allocate_payload)
    
    inventory_store.release("NO-LOCK-ROLLBACK-O-001", "NO-LOCK-SKU-001")
    print(f"  - 手动释放库存锁")
    
    rollback_payload = {
        "order_id": "NO-LOCK-ROLLBACK-O-001",
        "idempotency_key": "no-lock-rollback-key-001",
        "sku": "NO-LOCK-SKU-001"
    }
    
    result = rollback_allocation(rollback_payload)
    assert result["status"] == "rolled_back"
    print(f"  - 回滚状态: {result['status']}")
    
    audit_records = audit_store.get_by_idempotency_key("no-lock-rollback-key-001")
    rollback_skipped = [r for r in audit_records if r.event == "rollback_skipped"]
    assert len(rollback_skipped) == 1
    assert rollback_skipped[0].details.get("reason") == "no_active_lock_found"
    print(f"  - 审计记录显示跳过释放 (原因: {rollback_skipped[0].details.get('reason')}")


# ============================================================================
# 复杂审计版本关联测试
# ============================================================================

def test_allocate_rollback_reallocate_version_chain():
    """测试9: 分配 -> 回滚 -> 再分配 的版本链"""
    order_id = "VERSION-CHAIN-O-001"
    idempotency_key = "version-chain-key-001"
    sku = "VERSION-SKU-001"
    
    allocate_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku,
        "quantity": 2
    }
    
    result1 = allocate_order(allocate_payload)
    assert result1["version"] == 1
    print(f"  - 第一次分配版本: {result1['version']}")
    
    rollback_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku
    }
    
    result2 = rollback_allocation(rollback_payload)
    assert result2["version"] == 2
    assert result2["original_version"] == 1
    print(f"  - 回滚版本: {result2['version']}")
    
    result3 = allocate_order(allocate_payload)
    assert result3["version"] == 3
    print(f"  - 再分配版本: {result3['version']}")
    
    audit_records = audit_store.get_by_idempotency_key(idempotency_key)
    
    v1_events = [r for r in audit_records if r.version == 1]
    v2_events = [r for r in audit_records if r.version == 2]
    v3_events = [r for r in audit_records if r.version == 3]
    
    print(f"  - 版本 1 事件数: {len(v1_events)}")
    print(f"  - 版本 2 事件数: {len(v2_events)}")
    print(f"  - 版本 3 事件数: {len(v3_events)}")
    
    assert len(v1_events) > 0
    assert len(v2_events) > 0
    assert len(v3_events) > 0


def test_audit_record_cross_version_references():
    """测试10: 审计记录中的跨版本引用"""
    order_id = "CROSS-REF-O-001"
    idempotency_key = "cross-ref-key-001"
    sku = "CROSS-REF-SKU-001"
    
    allocate_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku,
        "quantity": 1
    }
    
    allocate_order(allocate_payload)
    
    rollback_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku
    }
    
    rollback_allocation(rollback_payload)
    
    audit_records = audit_store.get_by_idempotency_key(idempotency_key)
    
    rollback_started = [r for r in audit_records if r.event == "rollback_started"]
    assert len(rollback_started) == 1
    assert rollback_started[0].details.get("original_version") == 1
    print(f"  - rollback_started 引用版本: {rollback_started[0].details.get('original_version')}")
    
    inventory_released = [r for r in audit_records if r.event == "inventory_released"]
    assert len(inventory_released) == 1
    assert inventory_released[0].details.get("released_from_version") == 1
    print(f"  - inventory_released 引用版本: {inventory_released[0].details.get('released_from_version')}")
    
    rollback_completed = [r for r in audit_records if r.event == "rollback_completed"]
    assert len(rollback_completed) == 1
    assert rollback_completed[0].details.get("original_version") == 1
    print(f"  - rollback_completed 引用版本: {rollback_completed[0].details.get('original_version')}")


def test_multiple_rollback_audit_trail():
    """测试11: 多次分配-回滚的完整审计轨迹"""
    order_id = "AUDIT-TRAIL-O-001"
    idempotency_key = "audit-trail-key-001"
    sku = "AUDIT-SKU-001"
    
    allocate_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku,
        "quantity": 1
    }
    
    rollback_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku
    }
    
    result1 = allocate_order(allocate_payload)
    assert result1["version"] == 1
    print(f"  - 第 1 次分配版本: {result1['version']}")
    
    result2 = rollback_allocation(rollback_payload)
    assert result2["version"] == 2
    print(f"  - 第 1 次回滚版本: {result2['version']}")
    
    result3 = allocate_order(allocate_payload)
    assert result3["version"] == 3
    print(f"  - 第 2 次分配版本: {result3['version']}")
    
    result4 = rollback_allocation(rollback_payload)
    assert result4["version"] == 4
    print(f"  - 第 2 次回滚版本: {result4['version']}")
    
    result5 = allocate_order(allocate_payload)
    assert result5["version"] == 5
    print(f"  - 第 3 次分配版本: {result5['version']}")
    
    audit_records = audit_store.get_by_idempotency_key(idempotency_key)
    
    allocation_starts = [r for r in audit_records if r.event == "allocation_started"]
    rollback_starts = [r for r in audit_records if r.event == "rollback_started"]
    
    print(f"  - allocation_started 事件数: {len(allocation_starts)}")
    print(f"  - rollback_started 事件数: {len(rollback_starts)}")
    
    assert len(allocation_starts) == 3
    assert len(rollback_starts) == 2
    
    expected_versions = [1, 3, 5]
    actual_versions = sorted(set([r.version for r in allocation_starts]))
    assert actual_versions == expected_versions
    print(f"  - 分配版本: {actual_versions}")


# ============================================================================
# Celery 重试路径测试
# ============================================================================

def test_celery_task_failure_then_retry_success():
    """测试12: Celery 任务失败后重试成功"""
    order_id = "CELERY-RETRY-O-001"
    idempotency_key = "celery-retry-key-001"
    sku = "CELERY-SKU-001"
    
    payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku,
        "quantity": 3
    }
    
    result1 = allocate_order(payload)
    assert result1["status"] == "queued"
    assert result1["version"] == 1
    print(f"  - 第一次执行版本: {result1['version']}")
    
    record = idempotency_store.get(idempotency_key)
    assert record is not None
    assert record.status == IdempotencyStatus.COMPLETED
    
    inventory_store.release(order_id, sku)
    
    idempotency_store.update_status(
        idempotency_key,
        IdempotencyStatus.FAILED,
        error="模拟 Celery 任务处理失败"
    )
    print(f"  - 标记为 FAILED 状态")
    
    result2 = allocate_order(payload)
    assert result2["status"] == "queued"
    assert result2["version"] == 2
    print(f"  - 重试后版本: {result2['version']}")
    
    record_after = idempotency_store.get(idempotency_key)
    assert record_after.status == IdempotencyStatus.COMPLETED
    assert record_after.version == 2
    
    active_locks = inventory_store.get_active_locks(order_id)
    assert len(active_locks) == 1
    print(f"  - 最终库存锁数量: {len(active_locks)}")


def test_celery_task_multiple_retries():
    """测试13: Celery 任务多次重试"""
    order_id = "CELERY-MULTI-RETRY-O-001"
    idempotency_key = "celery-multi-retry-key-001"
    sku = "CELERY-MULTI-SKU-001"
    
    payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku,
        "quantity": 1
    }
    
    max_retries = 5
    
    for i in range(1, max_retries + 1):
        result = allocate_order(payload)
        expected_version = i
        assert result["version"] == expected_version
        print(f"  - 第 {i} 次执行版本: {result['version']}")
        
        if i < max_retries:
            inventory_store.release(order_id, sku)
            idempotency_store.update_status(
                idempotency_key,
                IdempotencyStatus.FAILED,
                error=f"模拟第 {i} 次处理失败"
            )
            print(f"  - 标记为 FAILED，准备重试")
    
    final_record = idempotency_store.get(idempotency_key)
    assert final_record.version == max_retries
    assert final_record.status == IdempotencyStatus.COMPLETED
    print(f"  - 最终版本: {final_record.version}")
    
    audit_records = audit_store.get_by_idempotency_key(idempotency_key)
    
    allocation_starts = [r for r in audit_records if r.event == "allocation_started"]
    assert len(allocation_starts) == max_retries
    
    versions_in_audit = sorted(set([r.version for r in allocation_starts]))
    expected_versions = list(range(1, max_retries + 1))
    assert versions_in_audit == expected_versions
    print(f"  - 审计记录中的版本: {versions_in_audit}")


def test_celery_task_rollback_after_failed_allocation():
    """测试14: Celery 任务在分配失败后的回滚"""
    order_id = "CELERY-ROLLBACK-O-001"
    idempotency_key = "celery-rollback-key-001"
    sku = "CELERY-ROLLBACK-SKU-001"
    
    allocate_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku,
        "quantity": 2
    }
    
    allocate_result = allocate_order(allocate_payload)
    assert allocate_result["status"] == "queued"
    assert allocate_result["version"] == 1
    print(f"  - 分配版本: {allocate_result['version']}")
    
    idempotency_store.update_status(
        idempotency_key,
        IdempotencyStatus.FAILED,
        error="后续处理失败，需要回滚"
    )
    print(f"  - 标记为 FAILED")
    
    rollback_payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku
    }
    
    rollback_result = rollback_allocation(rollback_payload)
    assert rollback_result["status"] == "rolled_back"
    assert rollback_result["version"] == 2
    assert rollback_result["original_version"] == 1
    print(f"  - 回滚版本: {rollback_result['version']}")
    
    active_locks = inventory_store.get_active_locks(order_id)
    assert len(active_locks) == 0
    print(f"  - 库存锁数量: {len(active_locks)}")
    
    final_record = idempotency_store.get(idempotency_key)
    assert final_record.status == IdempotencyStatus.ROLLED_BACK
    print(f"  - 最终状态: {final_record.status}")


def test_celery_task_idempotency_during_processing():
    """测试15: Celery 任务处理中的幂等性"""
    order_id = "CELERY-PROCESSING-O-001"
    idempotency_key = "celery-processing-key-001"
    sku = "CELERY-PROCESSING-SKU-001"
    
    idempotency_store.create(idempotency_key, order_id)
    idempotency_store.update_status(idempotency_key, IdempotencyStatus.PROCESSING)
    print(f"  - 标记为 PROCESSING 状态")
    
    payload = {
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "sku": sku,
        "quantity": 1
    }
    
    result = allocate_order(payload)
    
    assert result["status"] == "processing"
    assert result["message"] == "Request is being processed"
    print(f"  - 结果状态: {result['status']}")
    print(f"  - 消息: {result['message']}")
    
    record = idempotency_store.get(idempotency_key)
    assert record.status == IdempotencyStatus.PROCESSING


# ============================================================================
# 边界情况测试
# ============================================================================

def test_allocate_without_order_id():
    """测试16: 缺少 order_id 时返回错误"""
    result = allocate_order({"sku": "SKU-001", "quantity": 1})
    print(f"  - 结果状态: {result['status']}")
    print(f"  - 错误信息: {result.get('error', 'N/A')}")
    
    assert result["status"] == "error"
    assert "order_id is required" in result["error"]


def test_inventory_lock_for_different_sku_independent():
    """测试17: 不同 SKU 的库存锁相互独立"""
    order_id = "MULTI-SKU-O-001"
    
    inventory_store.lock(order_id, "SKU-A", 1)
    inventory_store.lock(order_id, "SKU-B", 2)
    inventory_store.lock(order_id, "SKU-C", 3)
    
    active_locks = inventory_store.get_active_locks(order_id)
    assert len(active_locks) == 3
    assert "SKU-A" in active_locks
    assert "SKU-B" in active_locks
    assert "SKU-C" in active_locks
    print(f"  - 锁定 3 个 SKU 后，活动锁数量: {len(active_locks)}")
    
    inventory_store.release(order_id, "SKU-B")
    
    active_locks_after = inventory_store.get_active_locks(order_id)
    assert len(active_locks_after) == 2
    assert "SKU-A" in active_locks_after
    assert "SKU-C" in active_locks_after
    assert "SKU-B" not in active_locks_after
    print(f"  - 释放 SKU-B 后，活动锁数量: {len(active_locks_after)}")


def test_idempotency_record_version_tracking():
    """测试18: 幂等记录的版本追踪"""
    idempotency_key = "version-track-key-001"
    order_id = "VERSION-TRACK-O-001"
    
    idempotency_store.create(idempotency_key, order_id)
    record = idempotency_store.get(idempotency_key)
    assert record.version == 1
    print(f"  - 初始版本: {record.version}")
    
    idempotency_store.update_status(
        idempotency_key,
        IdempotencyStatus.COMPLETED,
        result={"status": "queued"},
        increment_version=True
    )
    
    record_v2 = idempotency_store.get(idempotency_key)
    assert record_v2.version == 2
    print(f"  - 更新后版本: {record_v2.version}")
    
    idempotency_store.update_status(
        idempotency_key,
        IdempotencyStatus.ROLLED_BACK,
        result={"status": "rolled_back"},
        increment_version=True
    )
    
    record_v3 = idempotency_store.get(idempotency_key)
    assert record_v3.version == 3
    print(f"  - 回滚后版本: {record_v3.version}")


# ============================================================================
# 主函数
# ============================================================================

def main():
    """运行所有测试"""
    print("="*70)
    print("MeridianOps Core API - 综合并发与幂等测试")
    print("="*70)
    print(f"\n测试覆盖范围:")
    print("  1. 并发 Webhook 测试")
    print("  2. 库存锁回滚测试")
    print("  3. 复杂审计版本关联测试")
    print("  4. Celery 重试路径测试")
    print("  5. 边界情况测试")
    
    tests = [
        ("并发: 相同幂等键并发分配", test_concurrent_allocate_with_same_idempotency_key),
        ("并发: 不同幂等键互不干扰", test_concurrent_allocate_different_keys_no_interference),
        ("并发: 并发回滚已分配订单", test_concurrent_rollback_after_allocation),
        ("回滚: 回滚不存在的分配", test_rollback_nonexistent_allocation),
        ("回滚: 缺少幂等键返回错误", test_rollback_without_idempotency_key),
        ("回滚: 回滚已回滚的分配", test_rollback_already_rolled_back),
        ("回滚: 回滚释放库存锁", test_rollback_releases_inventory),
        ("回滚: 无活动锁时回滚", test_rollback_without_active_lock),
        ("版本: 分配-回滚-再分配版本链", test_allocate_rollback_reallocate_version_chain),
        ("版本: 跨版本引用", test_audit_record_cross_version_references),
        ("版本: 多次分配-回滚审计轨迹", test_multiple_rollback_audit_trail),
        ("Celery: 失败后重试成功", test_celery_task_failure_then_retry_success),
        ("Celery: 多次重试", test_celery_task_multiple_retries),
        ("Celery: 失败后回滚", test_celery_task_rollback_after_failed_allocation),
        ("Celery: 处理中幂等性", test_celery_task_idempotency_during_processing),
        ("边界: 缺少 order_id", test_allocate_without_order_id),
        ("边界: 多 SKU 锁独立", test_inventory_lock_for_different_sku_independent),
        ("边界: 版本追踪", test_idempotency_record_version_tracking),
    ]
    
    results = []
    for test_name, test_func in tests:
        success = run_test(test_name, test_func)
        results.append((test_name, success))
    
    print("\n" + "="*70)
    print("测试结果汇总")
    print("="*70)
    
    passed = 0
    failed = 0
    for test_name, success in results:
        status = "✓ 通过" if success else "✗ 失败"
        print(f"  {status}: {test_name}")
        if success:
            passed += 1
        else:
            failed += 1
    
    print(f"\n总计: {len(results)} 个测试")
    print(f"  通过: {passed}")
    print(f"  失败: {failed}")
    
    if failed == 0:
        print("\n" + "="*70)
        print("所有测试通过! ✓")
        print("="*70)
        return 0
    else:
        print("\n" + "="*70)
        print(f"有 {failed} 个测试失败! ✗")
        print("="*70)
        return 1


if __name__ == "__main__":
    sys.exit(main())