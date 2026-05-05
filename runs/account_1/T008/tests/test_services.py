import hashlib
import os
import pytest

from app.models import SessionLocal, init_db, Base, engine, RuleStatus, AuditAction
from app.services import (
    calculate_state,
    should_hit_new_version,
    create_rule_version,
    publish_rule_version,
    rollback_rule,
    evaluate_rule,
    ErrorCode,
)
from app.models import AuditRecord, HitRecord, GrayStrategy, RuleVersion


@pytest.fixture(scope="function")
def db_session():
    if os.path.exists("./test.db"):
        os.remove("./test.db")
    
    init_db()
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        if os.path.exists("./test.db"):
            os.remove("./test.db")


def create_and_publish_version(db, rule_name: str, version: str, gray_ratio: float = 1.0, operator: str = "test") -> dict:
    result = create_rule_version(db, rule_name, version, f"content for {version}")
    assert result["success"] == True
    version_id = result["version_id"]
    publish_result = publish_rule_version(db, version_id, gray_ratio=gray_ratio, operator=operator)
    assert publish_result["success"] == True
    return publish_result


def test_calculate_state_default():
    assert calculate_state({})["state"] == "draft"


class TestGrayBoundary:
    """灰度边界测试"""
    
    def test_gray_ratio_zero_never_hits(self):
        """灰度比例为0时永远不会命中"""
        for i in range(1000):
            request_id = f"test_{i}_{hash(i)}"
            result = should_hit_new_version(request_id, 0.0)
            assert result == False, f"gray_ratio=0.0 时 request_id={request_id} 不应命中"
    
    def test_gray_ratio_one_always_hits(self):
        """灰度比例为1时永远命中"""
        for i in range(1000):
            request_id = f"test_{i}_{hash(i)}"
            result = should_hit_new_version(request_id, 1.0)
            assert result == True, f"gray_ratio=1.0 时 request_id={request_id} 应该命中"
    
    def test_gray_ratio_negative_never_hits(self):
        """灰度比例为负数时永不命中"""
        test_ratios = [-0.0001, -0.1, -1.0, -100.0]
        for ratio in test_ratios:
            for i in range(100):
                request_id = f"test_{i}"
                result = should_hit_new_version(request_id, ratio)
                assert result == False, f"gray_ratio={ratio} 时不应命中"
    
    def test_gray_ratio_greater_than_one_always_hits(self):
        """灰度比例大于1时永远命中"""
        test_ratios = [1.0001, 1.1, 2.0, 100.0]
        for ratio in test_ratios:
            for i in range(100):
                request_id = f"test_{i}"
                result = should_hit_new_version(request_id, ratio)
                assert result == True, f"gray_ratio={ratio} 时应该命中"
    
    def test_normalized_zero_edge_case(self):
        """测试 normalized == 0.0 的极端情况"""
        found_zero_hash = False
        for i in range(100000):
            test_id = f"edge_{i}"
            hash_val = int(hashlib.md5(test_id.encode()).hexdigest()[:8], 16)
            normalized = hash_val / 0xFFFFFFFF
            
            if normalized == 0.0:
                found_zero_hash = True
                result = should_hit_new_version(test_id, 0.0)
                assert result == False, f"当 normalized=0.0 且 gray_ratio=0.0 时，应返回 False"
                
                result_1 = should_hit_new_version(test_id, 1.0)
                assert result_1 == True, f"当 normalized=0.0 且 gray_ratio=1.0 时，应返回 True"
                break
        
        print(f"\n[Info] found_zero_hash: {found_zero_hash}")
    
    def test_gray_ratio_distribution_50_percent(self, db_session):
        """测试50%灰度比例的分布情况"""
        result_v1 = create_and_publish_version(db_session, "risk", "1.0", gray_ratio=1.0)
        result_v2 = create_rule_version(db_session, "risk", "2.0", "content 2.0")
        assert result_v2["success"] == True
        publish_result = publish_rule_version(db_session, result_v2["version_id"], gray_ratio=0.5)
        assert publish_result["success"] == True
        
        hit_gray = 0
        hit_stable = 0
        total = 10000
        
        for i in range(total):
            request_id = f"dist_test_{i}_{hash(i)}"
            result = evaluate_rule(db_session, "risk", request_id, {})
            assert result["success"] == True
            if result.get("is_gray"):
                hit_gray += 1
            else:
                hit_stable += 1
        
        gray_ratio = hit_gray / total
        assert 0.4 < gray_ratio < 0.6, f"50%灰度比例测试失败，实际命中比例: {gray_ratio:.2%}"
        print(f"\n[Info] 50%灰度测试: 命中灰度={hit_gray}, 命中稳定={hit_stable}, 比例={gray_ratio:.2%}")
    
    def test_gray_ratio_very_small(self, db_session):
        """测试非常小的灰度比例 (0.1%)"""
        result_v1 = create_and_publish_version(db_session, "risk", "1.0", gray_ratio=1.0)
        result_v2 = create_rule_version(db_session, "risk", "2.0", "content 2.0")
        assert result_v2["success"] == True
        publish_result = publish_rule_version(db_session, result_v2["version_id"], gray_ratio=0.001)
        assert publish_result["success"] == True
        
        hit_gray = 0
        total = 10000
        
        for i in range(total):
            request_id = f"small_gray_{i}_{hash(i)}"
            result = evaluate_rule(db_session, "risk", request_id, {})
            if result.get("is_gray"):
                hit_gray += 1
        
        print(f"\n[Info] 0.1%灰度测试: 命中灰度={hit_gray}, 总数={total}")
        assert hit_gray <= 50, f"0.1%灰度比例下命中过多: {hit_gray}"
    
    def test_same_request_id_consistent(self, db_session):
        """同一个 request_id 应该有一致的命中结果"""
        result_v1 = create_and_publish_version(db_session, "risk", "1.0", gray_ratio=1.0)
        result_v2 = create_rule_version(db_session, "risk", "2.0", "content 2.0")
        assert result_v2["success"] == True
        publish_result = publish_rule_version(db_session, result_v2["version_id"], gray_ratio=0.5)
        assert publish_result["success"] == True
        
        request_id = "consistent_test_request_123"
        
        first_result = evaluate_rule(db_session, "risk", request_id, {})
        first_is_gray = first_result.get("is_gray")
        
        for i in range(10):
            result = evaluate_rule(db_session, "risk", request_id, {})
            assert result.get("is_gray") == first_is_gray, f"同一个 request_id 命中结果不一致，第{i+1}次"


class TestEmptyState:
    """空状态测试"""
    
    def test_evaluate_rule_no_rule_exists(self, db_session):
        """评估不存在的规则"""
        result = evaluate_rule(db_session, "non_existent_rule", "req_123", {})
        
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.RULE_NOT_FOUND
        assert "No active rule version" in result["message"]
    
    def test_evaluate_rule_empty_rule_name(self, db_session):
        """规则名为空"""
        test_cases = ["", "   ", None]
        for rule_name in test_cases:
            result = evaluate_rule(db_session, rule_name, "req_123", {})
            assert result["success"] == False
            assert result["error_code"] == ErrorCode.EMPTY_INPUT
    
    def test_evaluate_rule_empty_request_id(self, db_session):
        """request_id 为空"""
        create_and_publish_version(db_session, "test", "1.0")
        
        test_cases = ["", "   ", None]
        for request_id in test_cases:
            result = evaluate_rule(db_session, "test", request_id, {})
            assert result["success"] == False
            assert result["error_code"] == ErrorCode.EMPTY_INPUT
    
    def test_rollback_no_published_version(self, db_session):
        """回滚不存在的规则"""
        result = rollback_rule(db_session, "non_existent", "test_user")
        
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.RULE_NOT_FOUND
    
    def test_rollback_empty_rule_name(self, db_session):
        """回滚时规则名为空"""
        test_cases = ["", "   ", None]
        for rule_name in test_cases:
            result = rollback_rule(db_session, rule_name, "test")
            assert result["success"] == False
            assert result["error_code"] == ErrorCode.EMPTY_INPUT
    
    def test_create_rule_empty_inputs(self, db_session):
        """创建规则时参数为空"""
        result = create_rule_version(db_session, "", "1.0", "content")
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.EMPTY_INPUT
        
        result = create_rule_version(db_session, "rule", "", "content")
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.EMPTY_INPUT
        
        result = create_rule_version(db_session, "rule", "1.0", "")
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.EMPTY_INPUT
        
        result = create_rule_version(db_session, "rule", "1.0", "   ")
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.EMPTY_INPUT
    
    def test_publish_invalid_version_id(self, db_session):
        """发布无效的版本ID"""
        result = publish_rule_version(db_session, 0, gray_ratio=1.0)
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.EMPTY_INPUT
        
        result = publish_rule_version(db_session, -1, gray_ratio=1.0)
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.EMPTY_INPUT
        
        result = publish_rule_version(db_session, 99999, gray_ratio=1.0)
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.VERSION_NOT_FOUND
    
    def test_publish_invalid_gray_ratio(self, db_session):
        """发布时灰度比例无效"""
        create_result = create_rule_version(db_session, "rule", "1.0", "content")
        assert create_result["success"] == True
        version_id = create_result["version_id"]
        
        result = publish_rule_version(db_session, version_id, gray_ratio=-0.1)
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.INVALID_GRAY_RATIO
        
        result = publish_rule_version(db_session, version_id, gray_ratio=1.1)
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.INVALID_GRAY_RATIO
        
        result = publish_rule_version(db_session, version_id, gray_ratio=0.0)
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.INVALID_GRAY_RATIO


class TestRollbackConsistency:
    """回滚一致性测试"""
    
    def test_rollback_from_full_release(self, db_session):
        """从全量发布回滚"""
        create_and_publish_version(db_session, "rule", "1.0")
        create_and_publish_version(db_session, "rule", "2.0")
        
        current = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        assert current.version == "2.0"
        
        rollback_result = rollback_rule(db_session, "rule", "test_user")
        assert rollback_result["success"] == True
        assert rollback_result["current_version"] == "1.0"
        assert rollback_result["rolled_back_from"] == "2.0"
        
        current = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        assert current.version == "1.0"
        
        deprecated = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.DEPRECATED
        ).first()
        assert deprecated.version == "2.0"
    
    def test_rollback_gray_release_disables_strategy(self, db_session):
        """灰度发布时回滚禁用灰度策略"""
        create_and_publish_version(db_session, "rule", "1.0")
        
        v2_result = create_rule_version(db_session, "rule", "2.0", "content 2")
        assert v2_result["success"] == True
        publish_result = publish_rule_version(db_session, v2_result["version_id"], gray_ratio=0.5)
        assert publish_result["success"] == True
        
        gray_strategy = db_session.query(GrayStrategy).filter(
            GrayStrategy.is_active == 1
        ).first()
        assert gray_strategy is not None
        assert gray_strategy.gray_ratio == 0.5
        
        rollback_result = rollback_rule(db_session, "rule", "test_user")
        assert rollback_result["success"] == True
        assert rollback_result["action"] == "disabled_gray_strategy"
        
        gray_strategy = db_session.query(GrayStrategy).filter(
            GrayStrategy.is_active == 1
        ).first()
        assert gray_strategy is None, "灰度策略应该被禁用"
        
        stable = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        assert stable.version == "1.0"
    
    def test_rollback_multiple_versions(self, db_session):
        """多次回滚测试"""
        create_and_publish_version(db_session, "rule", "1.0")
        create_and_publish_version(db_session, "rule", "2.0")
        create_and_publish_version(db_session, "rule", "3.0")
        
        current = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        assert current.version == "3.0"
        
        rollback_rule(db_session, "rule", "test")
        current = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        assert current.version == "2.0"
        
        rollback_rule(db_session, "rule", "test")
        current = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        assert current.version == "1.0"
        
        result = rollback_rule(db_session, "rule", "test")
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.NO_PREVIOUS_VERSION
    
    def test_rollback_from_gray_to_full_then_rollback_again(self, db_session):
        """灰度 -> 全量 -> 回滚的复杂场景"""
        create_and_publish_version(db_session, "rule", "1.0")
        
        v2_result = create_rule_version(db_session, "rule", "2.0", "content 2")
        publish_rule_version(db_session, v2_result["version_id"], gray_ratio=0.3)
        
        v3_result = create_rule_version(db_session, "rule", "3.0", "content 3")
        publish_rule_version(db_session, v3_result["version_id"], gray_ratio=1.0)
        
        current = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        assert current.version == "3.0"
        
        active_gray = db_session.query(GrayStrategy).filter(
            GrayStrategy.is_active == 1
        ).first()
        assert active_gray is None, "全量发布后应该没有活跃的灰度策略"
        
        rollback_result = rollback_rule(db_session, "rule", "test")
        assert rollback_result["success"] == True
        assert rollback_result["current_version"] == "1.0"
    
    def test_rollback_no_previous_version(self, db_session):
        """只有一个版本时无法回滚"""
        create_and_publish_version(db_session, "rule", "1.0")
        
        result = rollback_rule(db_session, "rule", "test")
        assert result["success"] == False
        assert result["error_code"] == ErrorCode.NO_PREVIOUS_VERSION


class TestAuditRecords:
    """审计记录测试"""
    
    def test_create_audit_record(self, db_session):
        """创建规则版本时生成审计记录"""
        result = create_rule_version(db_session, "test_rule", "1.0", "content")
        assert result["success"] == True
        version_id = result["version_id"]
        
        audits = db_session.query(AuditRecord).filter(
            AuditRecord.rule_version_id == version_id,
            AuditRecord.action == AuditAction.CREATE
        ).all()
        
        assert len(audits) == 1
        audit = audits[0]
        assert "Created version 1.0" in audit.details
        assert audit.operator == "system"
    
    def test_publish_audit_record(self, db_session):
        """发布时生成审计记录"""
        create_result = create_rule_version(db_session, "rule", "1.0", "content")
        version_id = create_result["version_id"]
        
        publish_result = publish_rule_version(db_session, version_id, gray_ratio=1.0, operator="test_user")
        assert publish_result["success"] == True
        
        audits = db_session.query(AuditRecord).filter(
            AuditRecord.rule_version_id == version_id,
            AuditRecord.action == AuditAction.PUBLISH
        ).all()
        
        assert len(audits) == 1
        audit = audits[0]
        assert audit.operator == "test_user"
        assert "gray_ratio=1.0" in audit.details
        assert "mode=full" in audit.details
    
    def test_gray_publish_audit_record(self, db_session):
        """灰度发布时生成审计记录"""
        create_and_publish_version(db_session, "rule", "1.0")
        
        v2_result = create_rule_version(db_session, "rule", "2.0", "content 2")
        publish_result = publish_rule_version(
            db_session, v2_result["version_id"], gray_ratio=0.5, operator="admin"
        )
        assert publish_result["success"] == True
        
        audits = db_session.query(AuditRecord).filter(
            AuditRecord.rule_version_id == v2_result["version_id"],
            AuditRecord.action == AuditAction.PUBLISH
        ).all()
        
        assert len(audits) == 1
        audit = audits[0]
        assert audit.operator == "admin"
        assert "gray_ratio=0.5" in audit.details
        assert "mode=gray" in audit.details
    
    def test_rollback_audit_record_links_correct_version(self, db_session):
        """回滚审计记录关联正确的版本"""
        create_and_publish_version(db_session, "rule", "1.0")
        create_and_publish_version(db_session, "rule", "2.0")
        
        v1 = db_session.query(RuleVersion).filter_by(version="1.0").first()
        v2 = db_session.query(RuleVersion).filter_by(version="2.0").first()
        
        rollback_result = rollback_rule(db_session, "rule", operator="test_operator")
        assert rollback_result["success"] == True
        
        audits = db_session.query(AuditRecord).filter(
            AuditRecord.action == AuditAction.ROLLBACK
        ).all()
        
        assert len(audits) == 1
        audit = audits[0]
        
        assert audit.rule_version_id == v1.id, f"审计记录应关联回滚后生效的版本 v1 (id={v1.id}), 实际关联 id={audit.rule_version_id}"
        assert audit.operator == "test_operator"
        assert "Rolled back from version 2.0 to 1.0" in audit.details
    
    def test_rollback_gray_strategy_audit_record(self, db_session):
        """灰度策略回滚时的审计记录"""
        create_and_publish_version(db_session, "rule", "1.0")
        
        v2_result = create_rule_version(db_session, "rule", "2.0", "content 2")
        publish_rule_version(db_session, v2_result["version_id"], gray_ratio=0.3)
        
        v1 = db_session.query(RuleVersion).filter_by(version="1.0").first()
        
        rollback_result = rollback_rule(db_session, "rule", operator="admin")
        assert rollback_result["success"] == True
        
        audits = db_session.query(AuditRecord).filter(
            AuditRecord.action == AuditAction.ROLLBACK
        ).all()
        
        assert len(audits) == 1
        audit = audits[0]
        
        assert audit.rule_version_id == v1.id
        assert "Rolled back from gray version 2.0 to stable version 1.0" in audit.details
        assert audit.operator == "admin"
    
    def test_audit_trail_complete(self, db_session):
        """完整的审计追踪测试"""
        result1 = create_rule_version(db_session, "rule", "1.0", "content 1")
        publish_rule_version(db_session, result1["version_id"], gray_ratio=1.0, operator="user1")
        
        result2 = create_rule_version(db_session, "rule", "2.0", "content 2")
        publish_rule_version(db_session, result2["version_id"], gray_ratio=0.5, operator="user2")
        
        rollback_rule(db_session, "rule", operator="user3")
        
        audits = db_session.query(AuditRecord).order_by(AuditRecord.created_at).all()
        
        assert len(audits) >= 4
        
        audit_details = [(a.action.value, a.operator) for a in audits]
        
        assert ("create", "system") in audit_details
        assert ("publish", "user1") in audit_details
        assert ("publish", "user2") in audit_details
        assert ("rollback", "user3") in audit_details


class TestGrayRatioZeroIssue:
    """测试灰度比例为0时仍会命中新规则的问题（原测试用例）"""
    
    def test_should_hit_new_version_when_ratio_zero(self):
        request_ids_that_hash_to_zero = []
        for i in range(10000):
            test_id = f"test_request_{i}"
            hash_val = int(hashlib.md5(test_id.encode()).hexdigest()[:8], 16)
            normalized = hash_val / 0xFFFFFFFF
            if normalized == 0.0:
                request_ids_that_hash_to_zero.append(test_id)
        
        if request_ids_that_hash_to_zero:
            for request_id in request_ids_that_hash_to_zero:
                result = should_hit_new_version(request_id, 0.0)
                print(f"Request ID: {request_id}, normalized = 0.0, result = {result}")
                assert result == False, f"灰度比例为0时不应命中新版本，但请求 {request_id} 命中了"
        
        for i in range(1000):
            request_id = f"req_{i}"
            result = should_hit_new_version(request_id, 0.0)
            assert result == False, f"灰度比例为0时请求 {request_id} 不应命中新版本"
    
    def test_gray_ratio_zero_in_full_flow(self, db_session):
        v1_result = create_rule_version(db_session, "test_rule", "1.0", "content v1")
        assert v1_result["success"] == True
        publish_rule_version(db_session, v1_result["version_id"], gray_ratio=1.0)
        
        v2_result = create_rule_version(db_session, "test_rule", "2.0", "content v2")
        assert v2_result["success"] == True
        
        publish_result = publish_rule_version(db_session, v2_result["version_id"], gray_ratio=0.0)
        assert publish_result["success"] == False, "gray_ratio=0.0 时应该不允许发布"
        assert publish_result["error_code"] == ErrorCode.INVALID_GRAY_RATIO


class TestRollbackAuditRecordIssue:
    """测试回滚后审计记录关联错版本的问题（原测试用例）"""
    
    def test_rollback_audit_record_version_association(self, db_session):
        v1_result = create_rule_version(db_session, "test_rule", "1.0", "content v1")
        assert v1_result["success"] == True
        publish_rule_version(db_session, v1_result["version_id"], gray_ratio=1.0)
        
        v2_result = create_rule_version(db_session, "test_rule", "2.0", "content v2")
        assert v2_result["success"] == True
        publish_rule_version(db_session, v2_result["version_id"], gray_ratio=1.0)
        
        v1 = db_session.query(RuleVersion).filter_by(version="1.0").first()
        v2 = db_session.query(RuleVersion).filter_by(version="2.0").first()
        
        rollback_result = rollback_rule(db_session, "test_rule", operator="test_user")
        
        assert rollback_result["success"] == True
        assert rollback_result["rolled_back_from"] == "2.0"
        assert rollback_result["current_version"] == "1.0"
        
        audit_records = db_session.query(AuditRecord).filter(
            AuditRecord.action == "rollback"
        ).all()
        
        assert len(audit_records) == 1, "应该有且仅有一条回滚审计记录"
        
        audit = audit_records[0]
        
        print(f"审计记录 rule_version_id: {audit.rule_version_id}")
        print(f"回滚到的版本ID (v1): {v1.id}")
        print(f"被回滚的版本ID (v2): {v2.id}")
        print(f"审计记录详情: {audit.details}")
        
        expected_version_id = v1.id
        
        assert audit.rule_version_id == expected_version_id, (
            f"审计记录应关联回滚后生效的版本 (v1, id={v1.id}), "
            f"但实际关联的是 (id={audit.rule_version_id})"
        )
    
    def test_audit_record_reflects_correct_state(self, db_session):
        v1_result = create_rule_version(db_session, "test_rule", "1.0", "content v1")
        assert v1_result["success"] == True
        publish_rule_version(db_session, v1_result["version_id"], gray_ratio=1.0)
        
        v2_result = create_rule_version(db_session, "test_rule", "2.0", "content v2")
        assert v2_result["success"] == True
        publish_rule_version(db_session, v2_result["version_id"], gray_ratio=1.0)
        
        rollback_rule(db_session, "test_rule")
        
        audit = db_session.query(AuditRecord).filter(
            AuditRecord.action == "rollback"
        ).first()
        
        current_active = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "test_rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        
        v1 = db_session.query(RuleVersion).filter_by(version="1.0").first()
        
        assert current_active.id == v1.id, "回滚后当前活跃版本应该是 v1"
        assert audit.rule_version_id == current_active.id, "审计记录应关联当前活跃版本"
