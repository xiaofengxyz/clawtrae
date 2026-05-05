import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import functools
print = functools.partial(print, flush=True)

from app.models import SessionLocal, init_db, Base, engine
from app.services import (
    create_rule_version,
    publish_rule_version,
    rollback_rule,
    evaluate_rule,
    ErrorCode,
)
from app.models import AuditRecord, GrayStrategy, RuleStatus, RuleVersion


def cleanup_db():
    if os.path.exists("./test.db"):
        os.remove("./test.db")


def run_verification():
    cleanup_db()
    init_db()
    db = SessionLocal()
    
    try:
        all_passed = True
        
        print("=" * 60)
        print("开始验证所有功能")
        print("=" * 60)
        
        # === 测试1: 空状态处理 ===
        print("\n[1] 空状态和边界参数测试")
        print("-" * 40)
        
        test_cases = [
            ("", "req_123", "empty rule_name"),
            ("   ", "req_123", "whitespace rule_name"),
        ]
        
        for rule_name, req_id, desc in test_cases:
            result = evaluate_rule(db, rule_name, req_id, {})
            if result["success"] != False or result.get("error_code") != ErrorCode.EMPTY_INPUT:
                print(f"  ❌ 失败: {desc}")
                print(f"     success={result['success']}, error_code={result.get('error_code')}")
                all_passed = False
            else:
                print(f"  ✅ 通过: {desc}")
        
        result = evaluate_rule(db, "non_existent_rule", "req_123", {})
        if result["success"] != False or result.get("error_code") != ErrorCode.RULE_NOT_FOUND:
            print(f"  ❌ 失败: 不存在的规则")
            all_passed = False
        else:
            print(f"  ✅ 通过: 不存在的规则返回 RULE_NOT_FOUND")
        
        result = create_rule_version(db, "", "1.0", "content")
        if result.get("error_code") != ErrorCode.EMPTY_INPUT:
            print(f"  ❌ 失败: 创建规则时空 rule_name")
            all_passed = False
        else:
            print(f"  ✅ 通过: 创建规则时空参数检测")
        
        # === 测试2: 灰度边界测试 ===
        print("\n[2] 灰度边界测试")
        print("-" * 40)
        
        result = create_rule_version(db, "rule1", "1.0", "content 1")
        v1_id = result["version_id"]
        result = publish_rule_version(db, v1_id, gray_ratio=1.0)
        print(f"  ✅ 通过: 创建并发布 v1")
        
        result = create_rule_version(db, "rule1", "2.0", "content 2")
        v2_id = result["version_id"]
        
        result = publish_rule_version(db, v2_id, gray_ratio=0.0)
        if result.get("error_code") != ErrorCode.INVALID_GRAY_RATIO:
            print(f"  ❌ 失败: gray_ratio=0.0 应该被拒绝")
            all_passed = False
        else:
            print(f"  ✅ 通过: gray_ratio=0.0 被正确拒绝")
        
        result = publish_rule_version(db, v2_id, gray_ratio=-0.1)
        if result.get("error_code") != ErrorCode.INVALID_GRAY_RATIO:
            print(f"  ❌ 失败: gray_ratio=-0.1 应该被拒绝")
            all_passed = False
        else:
            print(f"  ✅ 通过: 负数灰度比例被正确拒绝")
        
        result = publish_rule_version(db, v2_id, gray_ratio=1.1)
        if result.get("error_code") != ErrorCode.INVALID_GRAY_RATIO:
            print(f"  ❌ 失败: gray_ratio=1.1 应该被拒绝")
            all_passed = False
        else:
            print(f"  ✅ 通过: 大于1的灰度比例被正确拒绝")
        
        result = publish_rule_version(db, v2_id, gray_ratio=0.5)
        if not result["success"]:
            print(f"  ❌ 失败: gray_ratio=0.5 应该成功发布")
            all_passed = False
        else:
            print(f"  ✅ 通过: gray_ratio=0.5 灰度发布成功")
        
        gray_strategy = db.query(GrayStrategy).filter(GrayStrategy.is_active == 1).first()
        assert gray_strategy.gray_ratio == 0.5
        
        # 测试灰度分布的一致性
        print("\n  测试灰度分布一致性...")
        test_request = "consistent_test_id_12345"
        first_result = evaluate_rule(db, "rule1", test_request, {})
        first_is_gray = first_result.get("is_gray")
        
        consistent = True
        for i in range(5):
            result = evaluate_rule(db, "rule1", test_request, {})
            if result.get("is_gray") != first_is_gray:
                consistent = False
                break
        
        if consistent:
            print(f"  ✅ 通过: 同一 request_id 命中结果一致 (is_gray={first_is_gray})")
        else:
            print(f"  ❌ 失败: 同一 request_id 命中结果不一致")
            all_passed = False
        
        # === 测试3: 回滚一致性测试 ===
        print("\n[3] 回滚一致性测试")
        print("-" * 40)
        
        result = rollback_rule(db, "rule1", operator="test_op")
        if not result["success"]:
            print(f"  ❌ 失败: 灰度策略回滚失败")
            all_passed = False
        else:
            print(f"  ✅ 通过: 灰度策略回滚成功")
            print(f"     action: {result.get('action')}")
            print(f"     current_version: {result.get('current_version')}")
        
        gray_strategy = db.query(GrayStrategy).filter(GrayStrategy.is_active == 1).first()
        if gray_strategy is not None:
            print(f"  ❌ 失败: 回滚后仍有活跃的灰度策略")
            all_passed = False
        else:
            print(f"  ✅ 通过: 回滚后灰度策略已禁用")
        
        v2 = db.query(RuleVersion).filter_by(version="2.0").first()
        if v2.status != RuleStatus.DRAFT:
            print(f"  ❌ 失败: v2 状态应为 DRAFT，实际为 {v2.status}")
            all_passed = False
        else:
            print(f"  ✅ 通过: v2 状态保持 DRAFT")
        
        # 测试多版本回滚
        print("\n  测试多版本回滚场景...")
        
        result = publish_rule_version(db, v2_id, gray_ratio=1.0, operator="admin")
        assert result["success"] == True
        print(f"  ✅ 通过: v2 全量发布成功")
        
        v2 = db.query(RuleVersion).filter_by(version="2.0").first()
        assert v2.status == RuleStatus.PUBLISHED
        
        result = rollback_rule(db, "rule1", operator="user1")
        if result.get("current_version") != "1.0":
            print(f"  ❌ 失败: 回滚后版本应为 1.0，实际为 {result.get('current_version')}")
            all_passed = False
        else:
            print(f"  ✅ 通过: 全量发布回滚成功，当前版本 {result.get('current_version')}")
        
        result = rollback_rule(db, "rule1", operator="user1")
        if result.get("error_code") != ErrorCode.NO_PREVIOUS_VERSION:
            print(f"  ❌ 失败: 没有上一个版本时应返回 NO_PREVIOUS_VERSION")
            all_passed = False
        else:
            print(f"  ✅ 通过: 没有上一个版本时正确返回 NO_PREVIOUS_VERSION")
        
        # === 测试4: 审计记录测试 ===
        print("\n[4] 审计记录测试")
        print("-" * 40)
        
        audits = db.query(AuditRecord).order_by(AuditRecord.created_at).all()
        
        print(f"  共找到 {len(audits)} 条审计记录:")
        for i, audit in enumerate(audits):
            print(f"    [{i+1}] action={audit.action.value}, operator={audit.operator}, rule_version_id={audit.rule_version_id}")
            print(f"         details: {audit.details}")
        
        create_audits = [a for a in audits if a.action.value == "create"]
        publish_audits = [a for a in audits if a.action.value == "publish"]
        rollback_audits = [a for a in audits if a.action.value == "rollback"]
        
        if len(create_audits) >= 2:
            print(f"  ✅ 通过: 有 {len(create_audits)} 条 create 审计记录")
        else:
            print(f"  ❌ 失败: create 审计记录不足")
            all_passed = False
        
        if len(publish_audits) >= 3:
            print(f"  ✅ 通过: 有 {len(publish_audits)} 条 publish 审计记录")
        else:
            print(f"  ❌ 失败: publish 审计记录不足")
            all_passed = False
        
        if len(rollback_audits) >= 2:
            print(f"  ✅ 通过: 有 {len(rollback_audits)} 条 rollback 审计记录")
        else:
            print(f"  ❌ 失败: rollback 审计记录不足")
            all_passed = False
        
        v1 = db.query(RuleVersion).filter_by(version="1.0").first()
        for audit in rollback_audits:
            if audit.details and "Rolled back" in audit.details and "to" in audit.details:
                if audit.rule_version_id != v1.id:
                    print(f"  ❌ 失败: 回滚审计记录应关联回滚后生效的版本 (v1.id={v1.id})")
                    print(f"     实际关联: rule_version_id={audit.rule_version_id}")
                    all_passed = False
                else:
                    print(f"  ✅ 通过: 回滚审计记录正确关联生效版本 (v1.id={v1.id})")
        
        # 验证 operator 字段
        admin_audits = [a for a in audits if a.operator == "admin"]
        user1_audits = [a for a in audits if a.operator == "user1"]
        test_op_audits = [a for a in audits if a.operator == "test_op"]
        
        if len(admin_audits) > 0 and len(user1_audits) > 0 and len(test_op_audits) > 0:
            print(f"  ✅ 通过: 不同操作者的审计记录都正确记录了 operator")
        else:
            print(f"  ⚠️  注意: 部分 operator 记录可能缺失")
        
        # === 测试总结 ===
        print("\n" + "=" * 60)
        print("验证总结")
        print("=" * 60)
        
        if all_passed:
            print("🎉 所有测试通过!")
            print("\n功能验证完成:")
            print("  ✅ 空状态处理 - 正确处理不存在的规则和空参数")
            print("  ✅ 灰度边界测试 - 正确处理 0/1/负数/大于1 的灰度比例")
            print("  ✅ 回滚一致性测试 - 灰度策略回滚、全量回滚、多版本回滚")
            print("  ✅ 审计记录测试 - 创建/发布/回滚都有正确的审计追踪")
            print("  ✅ 一致性测试 - 同一 request_id 命中结果一致")
            return True
        else:
            print("❌ 部分测试失败!")
            return False
            
    except Exception as e:
        print(f"\n❌ 测试过程中发生异常: {str(e)}")
        import traceback
        traceback.print_exc()
        return False
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        cleanup_db()


if __name__ == "__main__":
    success = run_verification()
    sys.exit(0 if success else 1)
