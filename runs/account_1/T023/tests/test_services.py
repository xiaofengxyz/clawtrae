import pytest
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import List, Dict, Any
from app.services import (
    allocate_order,
    rollback_allocation,
    record_audit,
    IdempotencyStatus,
    idempotency_store,
    inventory_store,
    audit_store
)


class TestIdempotency:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_allocate_order_default_state(self):
        result = allocate_order({"order_id": "O-1"})
        assert result["status"] == "queued"
    
    def test_record_audit_version(self):
        result = record_audit("created", "O-1")
        assert result["version"] == 1
    
    def test_duplicate_allocation_returns_duplicate_status(self):
        payload = {
            "order_id": "O-100",
            "idempotency_key": "test-key-100",
            "sku": "SKU-100",
            "quantity": 2
        }
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        assert result1["inventory_locked"] == True
        
        result2 = allocate_order(payload)
        assert result2["status"] == "duplicate"
        assert result2["message"] == "Request already processed"
        assert result2["original_result"]["status"] == "queued"
    
    def test_duplicate_allocation_does_not_lock_inventory_again(self):
        payload = {
            "order_id": "O-101",
            "idempotency_key": "test-key-101",
            "sku": "SKU-101",
            "quantity": 3
        }
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        
        active_locks = inventory_store.get_active_locks("O-101")
        assert len(active_locks) == 1
        
        result2 = allocate_order(payload)
        assert result2["status"] == "duplicate"
        
        active_locks_after = inventory_store.get_active_locks("O-101")
        assert len(active_locks_after) == 1
    
    def test_failed_allocation_can_be_retried(self):
        payload = {
            "order_id": "O-102",
            "idempotency_key": "test-key-102",
            "sku": "SKU-102",
            "quantity": 1
        }
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        
        inventory_store.release("O-102", "SKU-102")
        
        idempotency_record = idempotency_store.get("test-key-102")
        idempotency_record.status = IdempotencyStatus.FAILED
        
        result2 = allocate_order(payload)
        assert result2["status"] == "queued"
        assert result2["version"] == 2


class TestInventoryLocking:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_inventory_lock_is_atomic(self):
        assert inventory_store.has_active_lock("O-200", "SKU-200") == False
        
        lock_success = inventory_store.lock("O-200", "SKU-200", 5)
        assert lock_success == True
        assert inventory_store.has_active_lock("O-200", "SKU-200") == True
        
        lock_again = inventory_store.lock("O-200", "SKU-200", 5)
        assert lock_again == False
    
    def test_allocate_checks_existing_lock(self):
        inventory_store.lock("O-201", "SKU-201", 2)
        
        payload = {
            "order_id": "O-201",
            "idempotency_key": "test-key-201",
            "sku": "SKU-201",
            "quantity": 2
        }
        
        result = allocate_order(payload)
        assert result["status"] == "already_locked"
        assert result["message"] == "Inventory already locked for this order"


class TestAuditVersioning:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_rollback_uses_correct_version(self):
        allocate_payload = {
            "order_id": "O-300",
            "idempotency_key": "test-key-300",
            "sku": "SKU-300",
            "quantity": 1
        }
        
        allocate_result = allocate_order(allocate_payload)
        allocate_version = allocate_result["version"]
        assert allocate_version == 1
        
        rollback_payload = {
            "order_id": "O-300",
            "idempotency_key": "test-key-300",
            "sku": "SKU-300"
        }
        
        rollback_result = rollback_allocation(rollback_payload)
        assert rollback_result["status"] == "rolled_back"
        assert rollback_result["version"] == 2
        assert rollback_result["original_version"] == 1
    
    def test_audit_records_have_correct_versions(self):
        allocate_payload = {
            "order_id": "O-301",
            "idempotency_key": "test-key-301",
            "sku": "SKU-301",
            "quantity": 2
        }
        
        allocate_order(allocate_payload)
        
        rollback_payload = {
            "order_id": "O-301",
            "idempotency_key": "test-key-301",
            "sku": "SKU-301"
        }
        
        rollback_allocation(rollback_payload)
        
        audit_records = audit_store.get_by_idempotency_key("test-key-301")
        
        allocate_events = [r for r in audit_records if "allocation" in r.event or "inventory_locked" in r.event]
        rollback_events = [r for r in audit_records if "rollback" in r.event or "inventory_released" in r.event]
        
        for event in allocate_events:
            assert event.version == 1, f"Event {event.event} should have version 1, got {event.version}"
        
        for event in rollback_events:
            assert event.version == 2, f"Event {event.event} should have version 2, got {event.version}"
    
    def test_rollback_audit_references_original_version(self):
        allocate_payload = {
            "order_id": "O-302",
            "idempotency_key": "test-key-302",
            "sku": "SKU-302",
            "quantity": 3
        }
        
        allocate_order(allocate_payload)
        
        rollback_payload = {
            "order_id": "O-302",
            "idempotency_key": "test-key-302",
            "sku": "SKU-302"
        }
        
        rollback_allocation(rollback_payload)
        
        audit_records = audit_store.get_by_idempotency_key("test-key-302")
        
        inventory_released = [r for r in audit_records if r.event == "inventory_released"]
        assert len(inventory_released) == 1
        
        released_record = inventory_released[0]
        assert released_record.details is not None
        assert released_record.details.get("released_from_version") == 1


class TestRollbackIdempotency:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_duplicate_rollback_returns_already_rolled_back(self):
        allocate_payload = {
            "order_id": "O-400",
            "idempotency_key": "test-key-400",
            "sku": "SKU-400",
            "quantity": 1
        }
        
        allocate_order(allocate_payload)
        
        rollback_payload = {
            "order_id": "O-400",
            "idempotency_key": "test-key-400",
            "sku": "SKU-400"
        }
        
        result1 = rollback_allocation(rollback_payload)
        assert result1["status"] == "rolled_back"
        
        result2 = rollback_allocation(rollback_payload)
        assert result2["status"] == "already_rolled_back"
        assert result2["message"] == "Allocation already rolled back"


class TestBackwardCompatibility:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_allocate_without_idempotency_key_still_works(self):
        result = allocate_order({"order_id": "O-500"})
        assert result["status"] == "queued"
        assert "idempotency_key" in result
    
    def test_allocate_with_minimal_payload(self):
        result = allocate_order({"order_id": "O-501"})
        assert result["status"] == "queued"
        assert result["order_id"] == "O-501"
    
    def test_record_audit_backward_compatible(self):
        result = record_audit("test_event", "entity-123")
        assert result["event"] == "test_event"
        assert result["entity_id"] == "entity-123"
        assert result["version"] == 1
    
    def test_record_audit_with_custom_version(self):
        result = record_audit("test_event", "entity-456", version=5)
        assert result["version"] == 5


class TestConcurrentWebhook:
    """并发 Webhook 测试 - 模拟真实场景下的重复请求"""
    
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
        self._lock = threading.Lock()
    
    def test_concurrent_allocate_with_same_idempotency_key(self):
        """测试1: 多线程并发使用相同幂等键请求分配
        
        预期行为:
        - 只有一个线程能成功锁定库存 (status=queued)
        - 其他线程应返回 duplicate 状态
        - 库存锁数量始终为 1
        """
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
        
        assert len(queued_results) == 1, f"期望只有 1 个 queued 结果，实际有 {len(queued_results)} 个"
        assert len(duplicate_results) == num_threads - 1, f"期望 {num_threads - 1} 个 duplicate 结果，实际有 {len(duplicate_results)} 个"
        
        active_locks = inventory_store.get_active_locks("CONCURRENT-O-001")
        assert len(active_locks) == 1, f"库存锁数量应为 1，实际为 {len(active_locks)}"
    
    def test_concurrent_allocate_different_keys_no_interference(self):
        """测试2: 多线程使用不同幂等键请求，互不干扰
        
        预期行为:
        - 每个请求都能成功锁定库存
        - 每个订单有自己的独立锁
        """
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
        assert len(queued_results) == num_orders, f"所有 {num_orders} 个订单都应该成功，实际成功 {len(queued_results)} 个"
        
        for i in range(1, num_orders + 1):
            order_id = f"CONCURRENT-O-00{i}"
            active_locks = inventory_store.get_active_locks(order_id)
            assert len(active_locks) == 1, f"订单 {order_id} 应该有 1 个锁，实际有 {len(active_locks)} 个"
    
    def test_concurrent_rollback_after_allocation(self):
        """测试3: 并发回滚已分配的订单
        
        预期行为:
        - 第一次回滚成功 (status=rolled_back)
        - 其他回滚返回 already_rolled_back
        - 库存最终被释放
        """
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
        
        assert len(rolled_back_results) == 1, f"期望只有 1 个 rolled_back 结果，实际有 {len(rolled_back_results)} 个"
        assert len(already_rolled_back_results) == num_threads - 1
        
        active_locks_after = inventory_store.get_active_locks("CONCURRENT-ROLLBACK-O-001")
        assert len(active_locks_after) == 0, "库存应该被完全释放"


class TestInventoryRollbackScenarios:
    """库存锁回滚测试 - 覆盖各种回滚场景"""
    
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_rollback_nonexistent_allocation_returns_error(self):
        """测试1: 回滚不存在的分配应返回错误
        
        预期行为:
        - 返回 error 状态
        - 错误信息清晰
        """
        rollback_payload = {
            "order_id": "NONEXISTENT-O-001",
            "idempotency_key": "nonexistent-key-001",
            "sku": "SKU-001"
        }
        
        result = rollback_allocation(rollback_payload)
        assert result["status"] == "error"
        assert "No allocation found" in result["error"]
    
    def test_rollback_without_idempotency_key_returns_error(self):
        """测试2: 回滚必须提供幂等键
        
        预期行为:
        - 返回 error 状态
        - 明确要求 idempotency_key
        """
        rollback_payload = {
            "order_id": "O-001",
            "sku": "SKU-001"
        }
        
        result = rollback_allocation(rollback_payload)
        assert result["status"] == "error"
        assert "idempotency_key is required" in result["error"]
    
    def test_rollback_already_rolled_back_allocation(self):
        """测试3: 回滚已回滚的分配
        
        预期行为:
        - 返回 already_rolled_back 状态
        - 不产生副作用
        """
        allocate_payload = {
            "order_id": "ROLLBACK-TEST-O-001",
            "idempotency_key": "rollback-test-key-001",
            "sku": "ROLLBACK-SKU-001",
            "quantity": 2
        }
        
        allocate_result = allocate_order(allocate_payload)
        assert allocate_result["status"] == "queued"
        
        rollback_payload = {
            "order_id": "ROLLBACK-TEST-O-001",
            "idempotency_key": "rollback-test-key-001",
            "sku": "ROLLBACK-SKU-001"
        }
        
        result1 = rollback_allocation(rollback_payload)
        assert result1["status"] == "rolled_back"
        
        result2 = rollback_allocation(rollback_payload)
        assert result2["status"] == "already_rolled_back"
        assert result2["message"] == "Allocation already rolled back"
    
    def test_rollback_releases_inventory_lock(self):
        """测试4: 回滚正确释放库存锁
        
        预期行为:
        - 回滚前有活动锁
        - 回滚后锁被释放
        - 审计记录显示释放操作
        """
        allocate_payload = {
            "order_id": "RELEASE-TEST-O-001",
            "idempotency_key": "release-test-key-001",
            "sku": "RELEASE-SKU-001",
            "quantity": 3
        }
        
        allocate_order(allocate_payload)
        
        active_locks_before = inventory_store.get_active_locks("RELEASE-TEST-O-001")
        assert len(active_locks_before) == 1
        
        rollback_payload = {
            "order_id": "RELEASE-TEST-O-001",
            "idempotency_key": "release-test-key-001",
            "sku": "RELEASE-SKU-001"
        }
        
        rollback_allocation(rollback_payload)
        
        active_locks_after = inventory_store.get_active_locks("RELEASE-TEST-O-001")
        assert len(active_locks_after) == 0
        
        audit_records = audit_store.get_by_idempotency_key("release-test-key-001")
        inventory_released = [r for r in audit_records if r.event == "inventory_released"]
        assert len(inventory_released) == 1
    
    def test_rollback_without_active_lock(self):
        """测试5: 回滚时库存已被释放
        
        预期行为:
        - 仍返回 rolled_back 状态
        - 审计记录显示跳过释放
        """
        allocate_payload = {
            "order_id": "NO-LOCK-ROLLBACK-O-001",
            "idempotency_key": "no-lock-rollback-key-001",
            "sku": "NO-LOCK-SKU-001",
            "quantity": 1
        }
        
        allocate_order(allocate_payload)
        
        inventory_store.release("NO-LOCK-ROLLBACK-O-001", "NO-LOCK-SKU-001")
        
        rollback_payload = {
            "order_id": "NO-LOCK-ROLLBACK-O-001",
            "idempotency_key": "no-lock-rollback-key-001",
            "sku": "NO-LOCK-SKU-001"
        }
        
        result = rollback_allocation(rollback_payload)
        assert result["status"] == "rolled_back"
        
        audit_records = audit_store.get_by_idempotency_key("no-lock-rollback-key-001")
        rollback_skipped = [r for r in audit_records if r.event == "rollback_skipped"]
        assert len(rollback_skipped) == 1
        assert rollback_skipped[0].details.get("reason") == "no_active_lock_found"


class TestComplexAuditVersioning:
    """复杂审计版本关联测试 - 覆盖多轮分配-回滚场景"""
    
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_allocate_rollback_reallocate_version_chain(self):
        """测试1: 分配 -> 回滚 -> 再分配 的版本链
        
        预期行为:
        - 第一次分配: 版本 1
        - 回滚: 版本 2
        - 再分配: 版本 3
        - 每个阶段的审计记录关联到正确的版本
        """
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
        assert result1["status"] == "queued"
        
        rollback_payload = {
            "order_id": order_id,
            "idempotency_key": idempotency_key,
            "sku": sku
        }
        
        result2 = rollback_allocation(rollback_payload)
        assert result2["version"] == 2
        assert result2["original_version"] == 1
        assert result2["status"] == "rolled_back"
        
        result3 = allocate_order(allocate_payload)
        assert result3["version"] == 3
        assert result3["status"] == "queued"
        
        audit_records = audit_store.get_by_idempotency_key(idempotency_key)
        
        v1_events = [r for r in audit_records if r.version == 1]
        v2_events = [r for r in audit_records if r.version == 2]
        v3_events = [r for r in audit_records if r.version == 3]
        
        assert len(v1_events) > 0, "应该有版本 1 的事件"
        assert len(v2_events) > 0, "应该有版本 2 的事件"
        assert len(v3_events) > 0, "应该有版本 3 的事件"
        
        for event in v1_events:
            assert event.version == 1, f"事件 {event.event} 版本应为 1"
        
        for event in v2_events:
            assert event.version == 2, f"事件 {event.event} 版本应为 2"
        
        for event in v3_events:
            assert event.version == 3, f"事件 {event.event} 版本应为 3"
    
    def test_audit_record_cross_version_references(self):
        """测试2: 审计记录中的跨版本引用
        
        预期行为:
        - 回滚事件引用原始分配版本
        - 释放事件引用被释放的版本
        """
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
        
        inventory_released = [r for r in audit_records if r.event == "inventory_released"]
        assert len(inventory_released) == 1
        assert inventory_released[0].details.get("released_from_version") == 1
        
        rollback_completed = [r for r in audit_records if r.event == "rollback_completed"]
        assert len(rollback_completed) == 1
        assert rollback_completed[0].details.get("original_version") == 1
    
    def test_multiple_rollback_audit_trail(self):
        """测试3: 多次分配-回滚的完整审计轨迹
        
        预期行为:
        - 每个操作都有完整的审计记录
        - 版本号正确递增
        - 可以追踪完整的操作历史
        """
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
        
        result2 = rollback_allocation(rollback_payload)
        assert result2["version"] == 2
        
        result3 = allocate_order(allocate_payload)
        assert result3["version"] == 3
        
        result4 = rollback_allocation(rollback_payload)
        assert result4["version"] == 4
        
        result5 = allocate_order(allocate_payload)
        assert result5["version"] == 5
        
        audit_records = audit_store.get_by_idempotency_key(idempotency_key)
        
        allocation_starts = [r for r in audit_records if r.event == "allocation_started"]
        rollback_starts = [r for r in audit_records if r.event == "rollback_started"]
        
        assert len(allocation_starts) == 3, "应该有 3 次分配开始记录"
        assert len(rollback_starts) == 2, "应该有 2 次回滚开始记录"
        
        expected_versions = [1, 3, 5]
        actual_versions = sorted(set([r.version for r in allocation_starts]))
        assert actual_versions == expected_versions, f"分配版本应为 {expected_versions}，实际为 {actual_versions}"


class TestCeleryRetryPath:
    """Celery 重试路径测试 - 模拟异步任务失败与重试场景"""
    
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_celery_task_failure_then_retry_success(self):
        """测试1: Celery 任务失败后重试成功
        
        场景模拟:
        1. 第一次执行: 锁定库存成功，但后续处理失败
        2. 任务标记为 FAILED
        3. Celery 重试: 使用相同幂等键再次执行
        4. 重试成功
        
        预期行为:
        - 失败后可以重试
        - 重试时版本号递增
        - 库存处理正确
        """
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
        
        record = idempotency_store.get(idempotency_key)
        assert record is not None
        assert record.status == IdempotencyStatus.COMPLETED
        
        inventory_store.release(order_id, sku)
        
        idempotency_store.update_status(
            idempotency_key,
            IdempotencyStatus.FAILED,
            error="模拟 Celery 任务处理失败"
        )
        
        result2 = allocate_order(payload)
        assert result2["status"] == "queued"
        assert result2["version"] == 2
        
        record_after = idempotency_store.get(idempotency_key)
        assert record_after.status == IdempotencyStatus.COMPLETED
        assert record_after.version == 2
        
        active_locks = inventory_store.get_active_locks(order_id)
        assert len(active_locks) == 1
    
    def test_celery_task_multiple_retries(self):
        """测试2: Celery 任务多次重试
        
        场景模拟:
        - 多次失败，多次重试
        - 每次重试版本号递增
        
        预期行为:
        - 每次失败后都可以重试
        - 版本号正确递增
        """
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
            assert result["version"] == expected_version, f"第 {i} 次重试版本应为 {expected_version}，实际为 {result['version']}"
            
            if i < max_retries:
                inventory_store.release(order_id, sku)
                idempotency_store.update_status(
                    idempotency_key,
                    IdempotencyStatus.FAILED,
                    error=f"模拟第 {i} 次处理失败"
                )
        
        final_record = idempotency_store.get(idempotency_key)
        assert final_record.version == max_retries
        assert final_record.status == IdempotencyStatus.COMPLETED
        
        audit_records = audit_store.get_by_idempotency_key(idempotency_key)
        
        allocation_starts = [r for r in audit_records if r.event == "allocation_started"]
        assert len(allocation_starts) == max_retries
        
        versions_in_audit = sorted(set([r.version for r in allocation_starts]))
        expected_versions = list(range(1, max_retries + 1))
        assert versions_in_audit == expected_versions
    
    def test_celery_task_rollback_after_failed_allocation(self):
        """测试3: Celery 任务在分配失败后的回滚
        
        场景模拟:
        - 分配成功
        - 后续处理失败
        - 需要回滚已锁定的库存
        
        预期行为:
        - 回滚操作成功
        - 库存被释放
        - 版本号正确
        """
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
        
        idempotency_store.update_status(
            idempotency_key,
            IdempotencyStatus.FAILED,
            error="后续处理失败，需要回滚"
        )
        
        rollback_payload = {
            "order_id": order_id,
            "idempotency_key": idempotency_key,
            "sku": sku
        }
        
        rollback_result = rollback_allocation(rollback_payload)
        assert rollback_result["status"] == "rolled_back"
        assert rollback_result["version"] == 2
        assert rollback_result["original_version"] == 1
        
        active_locks = inventory_store.get_active_locks(order_id)
        assert len(active_locks) == 0
        
        final_record = idempotency_store.get(idempotency_key)
        assert final_record.status == IdempotencyStatus.ROLLED_BACK
    
    def test_celery_task_idempotency_during_processing(self):
        """测试4: Celery 任务处理中的幂等性
        
        场景模拟:
        - 任务开始处理 (PROCESSING 状态)
        - 相同幂等键的另一个请求到达
        
        预期行为:
        - 返回 processing 状态
        - 不重复处理
        """
        order_id = "CELERY-PROCESSING-O-001"
        idempotency_key = "celery-processing-key-001"
        sku = "CELERY-PROCESSING-SKU-001"
        
        idempotency_store.create(idempotency_key, order_id)
        idempotency_store.update_status(idempotency_key, IdempotencyStatus.PROCESSING)
        
        payload = {
            "order_id": order_id,
            "idempotency_key": idempotency_key,
            "sku": sku,
            "quantity": 1
        }
        
        result = allocate_order(payload)
        
        assert result["status"] == "processing"
        assert result["message"] == "Request is being processed"
        
        record = idempotency_store.get(idempotency_key)
        assert record.status == IdempotencyStatus.PROCESSING


class TestEdgeCases:
    """边界情况测试"""
    
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_allocate_without_order_id_returns_error(self):
        """测试1: 缺少 order_id 时返回错误"""
        result = allocate_order({"sku": "SKU-001", "quantity": 1})
        assert result["status"] == "error"
        assert "order_id is required" in result["error"]
    
    def test_rollback_without_order_id_returns_error(self):
        """测试2: 回滚缺少 order_id 时返回错误"""
        result = rollback_allocation({"idempotency_key": "test-key", "sku": "SKU-001"})
        assert result["status"] == "error"
    
    def test_inventory_lock_for_different_sku_independent(self):
        """测试3: 不同 SKU 的库存锁相互独立"""
        order_id = "MULTI-SKU-O-001"
        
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
    
    def test_idempotency_record_version_tracking(self):
        """测试4: 幂等记录的版本追踪"""
        idempotency_key = "version-track-key-001"
        order_id = "VERSION-TRACK-O-001"
        
        idempotency_store.create(idempotency_key, order_id)
        record = idempotency_store.get(idempotency_key)
        assert record.version == 1
        
        idempotency_store.update_status(
            idempotency_key,
            IdempotencyStatus.COMPLETED,
            result={"status": "queued"},
            increment_version=True
        )
        
        record_v2 = idempotency_store.get(idempotency_key)
        assert record_v2.version == 2
        
        idempotency_store.update_status(
            idempotency_key,
            IdempotencyStatus.ROLLED_BACK,
            result={"status": "rolled_back"},
            increment_version=True
        )
        
        record_v3 = idempotency_store.get(idempotency_key)
        assert record_v3.version == 3
