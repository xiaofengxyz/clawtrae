#!/usr/bin/env python3
"""并发测试 - 验证容量预约服务的并发安全性"""

import threading
import time
from app.services import (
    init_capacity,
    init_carrier_quota,
    create_reservation,
    release_reservation,
    get_capacity_status,
    _audit_logs,
    _reservations
)


def test_concurrent_reservation():
    """测试并发预约是否突破容量上限"""
    print("=== 测试1: 并发预约容量上限保护 ===\n")
    
    # 重置状态
    warehouse_id = "WH-CONCURRENT-001"
    carrier_id = "CAR-CONCURRENT-001"
    total_capacity = 100
    init_capacity(warehouse_id, total_capacity)
    init_carrier_quota(carrier_id, total_capacity)
    
    # 清空之前的预约和审计
    _reservations.clear()
    _audit_logs.clear()
    
    # 每个线程尝试预约 20 单位，总共 10 个线程，总计 200 单位（超过容量）
    thread_count = 10
    quantity_per_thread = 20
    results = []
    
    def thread_function(index):
        order_id = f"ORD-CONCURRENT-{index}"
        result = create_reservation(
            order_id=order_id,
            warehouse_id=warehouse_id,
            timeslot="2026-05-06-AM",
            carrier_id=carrier_id,
            quantity=quantity_per_thread
        )
        results.append((order_id, result))
    
    threads = []
    start_time = time.time()
    
    for i in range(thread_count):
        t = threading.Thread(target=thread_function, args=(i,))
        threads.append(t)
        t.start()
    
    for t in threads:
        t.join()
    
    elapsed_time = time.time() - start_time
    
    # 统计结果
    success_count = sum(1 for _, res in results if "status" in res and res["status"] == "success")
    error_count = len(results) - success_count
    
    print(f"并发预约完成，耗时: {elapsed_time:.2f}秒")
    print(f"成功预约数: {success_count}")
    print(f"失败预约数: {error_count}")
    
    # 检查容量状态
    status = get_capacity_status(warehouse_id, carrier_id)
    print(f"\n仓库容量 - 总量: {status['warehouse']['total']}, 已用: {status['warehouse']['used']}, 可用: {status['warehouse']['available']}")
    print(f"承运商配额 - 总量: {status['carrier']['total']}, 已用: {status['carrier']['used']}, 可用: {status['carrier']['available']}")
    
    # 验证容量检查
    assert status['warehouse']['used'] <= total_capacity, f"仓库容量超出上限!"
    assert status['carrier']['used'] <= total_capacity, f"承运商配额超出上限!"
    
    print("\n✅ 并发预约测试通过！容量未超出上限\n")
    
    return status


def test_concurrent_release():
    """测试并发释放和审计日志"""
    print("=== 测试2: 并发释放与审计一致性 ===\n")
    
    warehouse_id = "WH-RELEASE-001"
    carrier_id = "CAR-RELEASE-001"
    
    # 初始化并创建一些预约
    init_capacity(warehouse_id, 100)
    init_carrier_quota(carrier_id, 100)
    
    _reservations.clear()
    _audit_logs.clear()
    
    # 创建5个预约
    for i in range(5):
        order_id = f"ORD-RELEASE-{i}"
        create_reservation(
            order_id=order_id,
            warehouse_id=warehouse_id,
            timeslot="2026-05-06-AM",
            carrier_id=carrier_id,
            quantity=10
        )
    
    initial_audit_count = len(_audit_logs)
    print(f"初始审计日志数量（创建后）: {initial_audit_count}")
    
    # 并发释放
    results = []
    
    def release_thread(order_id):
        result = release_reservation(order_id)
        results.append((order_id, result))
    
    threads = []
    for i in range(5):
        t = threading.Thread(target=release_thread, args=(f"ORD-RELEASE-{i}",))
        threads.append(t)
        t.start()
    
    for t in threads:
        t.join()
    
    # 尝试重复释放（应该失败
    failed_release = release_reservation("ORD-RELEASE-0")
    print(f"\n重复释放结果: {failed_release}")
    
    # 检查审计日志
    final_audit_count = len(_audit_logs)
    print(f"\n最终审计日志数量: {final_audit_count}")
    
    # 验证审计日志
    release_audits = [log for log in _audit_logs if log["event"] == "RESERVATION_RELEASED"]
    print(f"释放审计日志数量: {len(release_audits)}")
    
    assert len(release_audits) == 5, "应该只有5个成功释放的审计记录"
    
    print("\n✅ 并发释放测试通过！审计日志与业务一致\n")


if __name__ == "__main__":
    print("开始并发安全测试\n")
    test_concurrent_reservation()
    test_concurrent_release()
    print("=== 所有测试通过 ===")
