import hashlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.models import SessionLocal, init_db, Base, engine
from app.services import (
    should_hit_new_version,
    create_rule_version,
    publish_rule_version,
    rollback_rule,
    evaluate_rule,
)
from app.models import AuditRecord, GrayStrategy, RuleStatus


def cleanup_db():
    if os.path.exists("./test.db"):
        os.remove("./test.db")


def test_gray_ratio_zero_fix():
    """
    验证灰度比例为0时不会命中新版本
    """
    print("\n" + "=" * 60)
    print("测试1: 灰度比例为0时不会命中新版本")
    print("=" * 60)
    
    cleanup_db()
    init_db()
    db = SessionLocal()
    
    try:
        print("\n1.1 测试 should_hit_new_version 函数边界条件...")
        
        test_cases = [
            (0.0, "灰度比例为0"),
            (-0.1, "灰度比例为负数"),
            (0.000001, "灰度比例接近0但大于0"),
            (1.0, "灰度比例为1"),
            (1.5, "灰度比例大于1"),
        ]
        
        all_passed = True
        for ratio, desc in test_cases:
            for i in range(100):
                request_id = f"test_req_{i}_{hash(i)}"
                result = should_hit_new_version(request_id, ratio)
                
                if ratio <= 0.0 and result:
                    print(f"  ❌ 失败: {desc} ({ratio}) 时 request_id={request_id} 错误地返回 True")
                    all_passed = False
                
                if ratio >= 1.0 and not result:
                    print(f"  ❌ 失败: {desc} ({ratio}) 时 request_id={request_id} 错误地返回 False")
                    all_passed = False
        
        if all_passed:
            print("  ✅ 通过: 边界条件测试全部通过")
        
        print("\n1.2 测试 normalized == 0.0 的极端情况...")
        
        found_zero_hash = False
        for i in range(100000):
            test_id = f"edge_case_{i}"
            hash_val = int(hashlib.md5(test_id.encode()).hexdigest()[:8], 16)
            normalized = hash_val / 0xFFFFFFFF
            
            if normalized == 0.0:
                found_zero_hash = True
                result = should_hit_new_version(test_id, 0.0)
                if result:
                    print(f"  ❌ 失败: 当 normalized=0.0 且 gray_ratio=0.0 时，仍返回 True")
                    all_passed = False
                else:
                    print(f"  ✅ 通过: 找到 normalized=0.0 的 request_id ({test_id})，gray_ratio=0.0 时正确返回 False")
                break
        
        if not found_zero_hash:
            print("  ⚠️  未找到 normalized=0.0 的极端测试用例 (概率极低)，但逻辑已通过边界检查保护")
        
        print("\n1.3 集成测试: 完整规则评估流程...")
        
        v1 = create_rule_version(db, "risk_rule", "1.0", "stable version")
        publish_rule_version(db, v1.id, gray_ratio=1.0)
        
        v2 = create_rule_version(db, "risk_rule", "2.0", "new version")
        publish_rule_version(db, v2.id, gray_ratio=0.0)
        
        gray_strategy = db.query(GrayStrategy).filter(GrayStrategy.is_active == 1).first()
        assert gray_strategy.gray_ratio == 0.0
        
        hit_gray_count = 0
        for i in range(1000):
            request_id = f"integration_{i}"
            result = evaluate_rule(db, "risk_rule", request_id, {})
            if result.get("is_gray"):
                hit_gray_count += 1
                print(f"  ❌ 失败: 请求 {request_id} 在灰度比例为0时命中了新版本")
                all_passed = False
        
        if hit_gray_count == 0:
            print(f"  ✅ 通过: 1000个请求在灰度比例为0时全部命中稳定版本")
        
        return all_passed
        
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        cleanup_db()


def test_rollback_audit_record_fix():
    """
    验证回滚后审计记录关联正确的版本
    """
    print("\n" + "=" * 60)
    print("测试2: 回滚后审计记录关联正确的版本")
    print("=" * 60)
    
    cleanup_db()
    init_db()
    db = SessionLocal()
    
    try:
        all_passed = True
        
        print("\n2.1 创建并发布两个版本...")
        
        v1 = create_rule_version(db, "risk_rule", "1.0", "version 1")
        publish_rule_version(db, v1.id, gray_ratio=1.0)
        print(f"  - 已创建 v1 (id={v1.id}), 状态: PUBLISHED")
        
        v2 = create_rule_version(db, "risk_rule", "2.0", "version 2")
        publish_rule_version(db, v2.id, gray_ratio=1.0)
        print(f"  - 已创建 v2 (id={v2.id}), 状态: PUBLISHED")
        
        db.refresh(v1)
        db.refresh(v2)
        print(f"  - v1 状态: {v1.status.value}, v2 状态: {v2.status.value}")
        
        print("\n2.2 执行回滚操作...")
        
        rollback_result = rollback_rule(db, "risk_rule", operator="admin")
        print(f"  - 回滚结果: {rollback_result}")
        
        assert rollback_result["success"] == True
        assert rollback_result["rolled_back_from"] == "2.0"
        assert rollback_result["current_version"] == "1.0"
        
        print("\n2.3 验证审计记录...")
        
        audit_records = db.query(AuditRecord).filter(
            AuditRecord.action == "rollback"
        ).all()
        
        assert len(audit_records) == 1
        audit = audit_records[0]
        
        print(f"  - 审计记录详情: {audit.details}")
        print(f"  - 审计记录关联的版本ID: {audit.rule_version_id}")
        print(f"  - 回滚到的版本 (v1) ID: {v1.id}")
        print(f"  - 被回滚的版本 (v2) ID: {v2.id}")
        
        if audit.rule_version_id == v1.id:
            print("  ✅ 通过: 审计记录正确关联回滚后生效的版本 (v1)")
        else:
            print(f"  ❌ 失败: 审计记录关联了错误的版本。期望 {v1.id}, 实际 {audit.rule_version_id}")
            all_passed = False
        
        print("\n2.4 验证回滚后版本状态...")
        
        db.refresh(v1)
        db.refresh(v2)
        
        print(f"  - v1 状态: {v1.status.value}")
        print(f"  - v2 状态: {v2.status.value}")
        
        if v1.status == RuleStatus.PUBLISHED:
            print("  ✅ 通过: v1 已恢复为 PUBLISHED 状态")
        else:
            print(f"  ❌ 失败: v1 状态应为 PUBLISHED, 实际为 {v1.status.value}")
            all_passed = False
        
        if v2.status == RuleStatus.DEPRECATED:
            print("  ✅ 通过: v2 已标记为 DEPRECATED 状态")
        else:
            print(f"  ❌ 失败: v2 状态应为 DEPRECATED, 实际为 {v2.status.value}")
            all_passed = False
        
        return all_passed
        
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        cleanup_db()


if __name__ == "__main__":
    print("\n" + "=" * 60)
    print("开始验证修复效果")
    print("=" * 60)
    
    test1_passed = test_gray_ratio_zero_fix()
    test2_passed = test_rollback_audit_record_fix()
    
    print("\n" + "=" * 60)
    print("测试总结")
    print("=" * 60)
    
    if test1_passed:
        print("✅ 测试1 通过: 灰度比例为0时不会命中新版本")
    else:
        print("❌ 测试1 失败")
    
    if test2_passed:
        print("✅ 测试2 通过: 回滚后审计记录关联正确的版本")
    else:
        print("❌ 测试2 失败")
    
    if test1_passed and test2_passed:
        print("\n🎉 所有测试通过! 修复验证成功!")
        sys.exit(0)
    else:
        print("\n❌ 部分测试失败!")
        sys.exit(1)
