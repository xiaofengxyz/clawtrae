#!/usr/bin/env python
"""简单测试脚本"""

import sys
sys.path.insert(0, 'd:/workplace/openclaw-trae/runs/account_1/T023')

from app.services import (
    allocate_order,
    rollback_allocation,
    IdempotencyStatus,
    idempotency_store,
    inventory_store,
    audit_store
)


def clear_stores():
    idempotency_store._records.clear()
    inventory_store._locks.clear()
    audit_store._records.clear()


def run_test(name, func):
    print(f"\n{name}...")
    clear_stores()
    try:
        func()
        print(f"  [OK] 通过")
        return True
    except AssertionError as e:
        print(f"  [FAIL] 断言失败: {e}")
        import traceback
        traceback.print_exc()
        return False
    except Exception as e:
        print(f"  [FAIL] 错误: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_basic_allocate():
    result = allocate_order({'order_id': 'TEST-001', 'idempotency_key': 'key-001'})
    assert result['status'] == 'queued'
    assert result['version'] == 1
    print(f"    状态: {result['status']}, 版本: {result['version']}")


def test_duplicate_allocate():
    payload = {'order_id': 'TEST-002', 'idempotency_key': 'key-002', 'sku': 'SKU-002', 'quantity': 2}
    
    result1 = allocate_order(payload)
    assert result1['status'] == 'queued'
    print(f"    第一次: {result1['status']}")
    
    result2 = allocate_order(payload)
    assert result2['status'] == 'duplicate'
    print(f"    第二次: {result2['status']}")
    
    locks = inventory_store.get_active_locks('TEST-002')
    assert len(locks) == 1
    print(f"    库存锁数量: {len(locks)}")


def test_rollback():
    allocate_payload = {'order_id': 'TEST-003', 'idempotency_key': 'key-003', 'sku': 'SKU-003', 'quantity': 1}
    rollback_payload = {'order_id': 'TEST-003', 'idempotency_key': 'key-003', 'sku': 'SKU-003'}
    
    result1 = allocate_order(allocate_payload)
    assert result1['status'] == 'queued'
    print(f"    分配: {result1['status']}, 版本: {result1['version']}")
    
    locks_before = inventory_store.get_active_locks('TEST-003')
    assert len(locks_before) == 1
    
    result2 = rollback_allocation(rollback_payload)
    assert result2['status'] == 'rolled_back'
    print(f"    回滚: {result2['status']}, 版本: {result2['version']}, 原始版本: {result2['original_version']}")
    
    locks_after = inventory_store.get_active_locks('TEST-003')
    assert len(locks_after) == 0
    print(f"    回滚后库存锁数量: {len(locks_after)}")


def test_failed_allocation_retry():
    payload = {'order_id': 'TEST-004', 'idempotency_key': 'key-004', 'sku': 'SKU-004', 'quantity': 1}
    
    result1 = allocate_order(payload)
    assert result1['status'] == 'queued'
    assert result1['version'] == 1
    print(f"    第一次: {result1['status']}, 版本: {result1['version']}")
    
    inventory_store.release('TEST-004', 'SKU-004')
    idempotency_store.update_status('key-004', IdempotencyStatus.FAILED, error='模拟失败')
    
    result2 = allocate_order(payload)
    assert result2['status'] == 'queued'
    assert result2['version'] == 2
    print(f"    重试后: {result2['status']}, 版本: {result2['version']}")


def test_version_chain():
    allocate_payload = {'order_id': 'TEST-005', 'idempotency_key': 'key-005', 'sku': 'SKU-005', 'quantity': 1}
    rollback_payload = {'order_id': 'TEST-005', 'idempotency_key': 'key-005', 'sku': 'SKU-005'}
    
    result1 = allocate_order(allocate_payload)
    assert result1['version'] == 1
    print(f"    第1次分配: 版本 {result1['version']}")
    
    result2 = rollback_allocation(rollback_payload)
    assert result2['version'] == 2
    print(f"    第1次回滚: 版本 {result2['version']}")
    
    result3 = allocate_order(allocate_payload)
    assert result3['version'] == 3
    print(f"    第2次分配: 版本 {result3['version']}")
    
    audit_records = audit_store.get_by_idempotency_key('key-005')
    versions = sorted(set([r.version for r in audit_records]))
    assert versions == [1, 2, 3]
    print(f"    审计记录版本: {versions}")


def test_concurrent_allocate():
    import threading
    from concurrent.futures import ThreadPoolExecutor, as_completed
    
    payload = {'order_id': 'TEST-006', 'idempotency_key': 'key-006', 'sku': 'SKU-006', 'quantity': 10}
    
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
    
    queued_results = [r for r in results if r.get('status') == 'queued']
    duplicate_results = [r for r in results if r.get('status') == 'duplicate']
    
    print(f"    总请求数: {num_threads}")
    print(f"    queued 结果数: {len(queued_results)}")
    print(f"    duplicate 结果数: {len(duplicate_results)}")
    
    assert len(queued_results) == 1
    assert len(duplicate_results) == num_threads - 1
    
    locks = inventory_store.get_active_locks('TEST-006')
    assert len(locks) == 1
    print(f"    最终库存锁数量: {len(locks)}")


def test_celery_retry_simulation():
    order_id = 'TEST-007'
    idempotency_key = 'key-007'
    sku = 'SKU-007'
    
    payload = {'order_id': order_id, 'idempotency_key': idempotency_key, 'sku': sku, 'quantity': 3}
    
    result1 = allocate_order(payload)
    assert result1['status'] == 'queued'
    assert result1['version'] == 1
    print(f"    第一次执行: {result1['status']}, 版本: {result1['version']}")
    
    inventory_store.release(order_id, sku)
    idempotency_store.update_status(idempotency_key, IdempotencyStatus.FAILED, error='模拟 Celery 任务失败')
    print(f"    标记为 FAILED 状态")
    
    result2 = allocate_order(payload)
    assert result2['status'] == 'queued'
    assert result2['version'] == 2
    print(f"    重试后: {result2['status']}, 版本: {result2['version']}")
    
    record = idempotency_store.get(idempotency_key)
    assert record.status == IdempotencyStatus.COMPLETED
    assert record.version == 2
    print(f"    最终状态: {record.status}, 版本: {record.version}")


def test_audit_version_reference():
    allocate_payload = {'order_id': 'TEST-008', 'idempotency_key': 'key-008', 'sku': 'SKU-008', 'quantity': 1}
    rollback_payload = {'order_id': 'TEST-008', 'idempotency_key': 'key-008', 'sku': 'SKU-008'}
    
    allocate_order(allocate_payload)
    rollback_allocation(rollback_payload)
    
    audit_records = audit_store.get_by_idempotency_key('key-008')
    
    inventory_released = [r for r in audit_records if r.event == 'inventory_released']
    assert len(inventory_released) == 1
    assert inventory_released[0].details.get('released_from_version') == 1
    print(f"    inventory_released 引用版本: {inventory_released[0].details.get('released_from_version')}")
    
    rollback_started = [r for r in audit_records if r.event == 'rollback_started']
    assert len(rollback_started) == 1
    assert rollback_started[0].details.get('original_version') == 1
    print(f"    rollback_started 引用版本: {rollback_started[0].details.get('original_version')}")


def test_edge_cases():
    result1 = allocate_order({'sku': 'SKU-009', 'quantity': 1})
    assert result1['status'] == 'error'
    assert 'order_id is required' in result1['error']
    print(f"    缺少 order_id: {result1['status']}")
    
    result2 = rollback_allocation({'order_id': 'TEST-009', 'sku': 'SKU-009'})
    assert result2['status'] == 'error'
    assert 'idempotency_key is required' in result2['error']
    print(f"    缺少 idempotency_key: {result2['status']}")
    
    result3 = rollback_allocation({'order_id': 'TEST-009', 'idempotency_key': 'non-existent-key'})
    assert result3['status'] == 'error'
    assert 'No allocation found' in result3['error']
    print(f"    不存在的分配: {result3['status']}")


def test_multiple_sku_locks():
    order_id = 'TEST-010'
    
    inventory_store.lock(order_id, 'SKU-A', 1)
    inventory_store.lock(order_id, 'SKU-B', 2)
    inventory_store.lock(order_id, 'SKU-C', 3)
    
    active_locks = inventory_store.get_active_locks(order_id)
    assert len(active_locks) == 3
    print(f"    锁定 3 个 SKU 后活动锁数量: {len(active_locks)}")
    
    inventory_store.release(order_id, 'SKU-B')
    
    active_locks_after = inventory_store.get_active_locks(order_id)
    assert len(active_locks_after) == 2
    assert 'SKU-A' in active_locks_after
    assert 'SKU-C' in active_locks_after
    assert 'SKU-B' not in active_locks_after
    print(f"    释放 SKU-B 后活动锁数量: {len(active_locks_after)}")


def main():
    print("="*60)
    print("并发与幂等测试 - 验证")
    print("="*60)
    
    tests = [
        ("测试1: 基础分配", test_basic_allocate),
        ("测试2: 重复分配", test_duplicate_allocate),
        ("测试3: 回滚操作", test_rollback),
        ("测试4: 失败后重试", test_failed_allocation_retry),
        ("测试5: 版本链", test_version_chain),
        ("测试6: 并发分配", test_concurrent_allocate),
        ("测试7: Celery 重试模拟", test_celery_retry_simulation),
        ("测试8: 审计版本引用", test_audit_version_reference),
        ("测试9: 边界情况", test_edge_cases),
        ("测试10: 多 SKU 锁独立性", test_multiple_sku_locks),
    ]
    
    results = []
    for name, func in tests:
        success = run_test(name, func)
        results.append(success)
    
    print("\n" + "="*60)
    print("测试结果汇总")
    print("="*60)
    
    passed = sum(results)
    failed = len(results) - passed
    
    print(f"\n总计: {len(results)} 个测试")
    print(f"  通过: {passed}")
    print(f"  失败: {failed}")
    
    if failed == 0:
        print("\n" + "="*60)
        print("所有测试通过!")
        print("="*60)
        return 0
    else:
        print("\n" + "="*60)
        print(f"有 {failed} 个测试失败!")
        print("="*60)
        return 1


if __name__ == "__main__":
    sys.exit(main())