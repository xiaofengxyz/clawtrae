#!/usr/bin/env python3
"""完整的并发测试验证"""

import sys
import os
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.services import (
    init_capacity,
    init_carrier_quota,
    create_reservation,
    release_reservation,
    get_capacity_status,
    _reservations,
    _audit_logs
)


def main():
    print("=" * 60)
    print("容量预约服务 - 并发安全修复验证")
    print("=" * 60 + "\n")

    # 重置所有状态
    _reservations.clear()
    _audit_logs.clear()

    # 测试1：并发预约
    print("【测试1】并发预约 - 验证容量上限保护")
    print("-" * 60)
    
    warehouse_id = "WH-CONCURRENT"
    carrier_id = "CAR-CONCURRENT"
    total_capacity = 100
    init_capacity(warehouse_id, total_capacity)
    init_carrier_quota(carrier_id, total_capacity)
    
    # 创建多个并发线程
    thread_count = 10
    quantity_per_thread = 20
    results = []
    lock = threading.Lock()
    
    def worker(index):
        order_id = f"ORD-{index:02d}"
        result = create_reservation(
            order_id=order_id,
            warehouse_id=warehouse_id,
            timeslot="2026-05-06-SLOT",
            carrier_id=carrier_id,
            quantity=quantity_per_thread
        )
        with lock:
            results.append((index, order_id, result))
    
    threads = []
    start_time = time.time()
    
    for i in range(thread_count):
        t = threading.Thread(target=worker, args=(i,))
        threads.append(t)
    
    print(f"启动 {thread_count} 个并发线程...")
    print(f"每个线程预约 {quantity_per_thread} 单位")
    print(f"总计尝试预约: {thread_count * quantity_per_thread} 单位")
    print(f"容量上限: {total_capacity} 单位\n")
    
    for t in threads:
        t.start()
    
    for t in threads:
        t.join()
    
    elapsed = time.time() - start_time
    
    # 统计结果
    success_orders = []
    failed_orders = []
    
    for idx, oid, res in results:
        if 'status' in res and res['status'] == 'success':
            success_orders.append(oid)
        else:
            failed_orders.append((oid, res.get('code', 'UNKNOWN')))
    
    print(f"执行时间: {elapsed:.2f} 秒")
    print(f"成功预约: {len(success_orders)} 单")
    print(f"失败预约: {len(failed_orders)} 单")
    if failed_orders:
        print(f"失败原因: {', '.join([code for _, code in failed_orders])}")
    
    status = get_capacity_status(warehouse_id, carrier_id)
    print(f"\n最终容量状态:")
    print(f"  仓库: 总量={status['warehouse']['total']}, 已用={status['warehouse']['used']}, 可用={status['warehouse']['available']}")
    print(f"  承运商: 总量={status['carrier']['total']}, 已用={status['carrier']['used']}, 可用={status['carrier']['available']}")
    
    # 验证结果
    passed = True
    if status['warehouse']['used'] > total_capacity:
        print("\n❌ 失败: 仓库容量超出上限！")
        passed = False
    elif status['carrier']['used'] > total_capacity:
        print("\n❌ 失败: 承运商配额超出上限！")
        passed = False
    else:
        print("\n✅ 通过: 容量上限保护有效！")
    
    print("\n" + "=" * 60)
    
    # 测试2：审计日志验证
    print("\n【测试2】审计日志 - 验证业务一致性")
    print("-" * 60)
    
    create_audits = [log for log in _audit_logs if log['event'] == 'RESERVATION_CREATED']
    print(f"创建预约审计日志: {len(create_audits)} 条")
    print(f"成功预约数: {len(success_orders)}")
    
    if len(create_audits) == len(success_orders):
        print("✅ 通过: 审计日志与实际成功数一致")
    else:
        print("❌ 失败: 审计日志数量与成功数不一致")
        passed = False
    
    print("\n" + "=" * 60)
    if passed:
        print("\n🎉 所有测试通过！修复有效！")
    else:
        print("\n❌ 部分测试失败！")
    
    print("=" * 60)


if __name__ == "__main__":
    main()

