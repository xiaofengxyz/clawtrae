import hashlib
import os
import pytest

from app.models import SessionLocal, init_db, Base, engine
from app.services import (
    calculate_state,
    should_hit_new_version,
    create_rule_version,
    publish_rule_version,
    rollback_rule,
    evaluate_rule,
)
from app.models import AuditRecord, HitRecord, GrayStrategy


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


def test_calculate_state_default():
    assert calculate_state({})["state"] == "draft"


class TestGrayRatioZeroIssue:
    """测试灰度比例为0时仍会命中新规则的问题"""
    
    def test_should_hit_new_version_when_ratio_zero(self):
        """
        【问题复现】当 gray_ratio = 0.0 时，
        由于使用 <= 比较，当 normalized = 0.0 时会返回 True
        """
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
        """
        【集成测试】验证在完整的规则评估流程中，
        灰度比例为0时是否会错误命中新版本
        """
        v1 = create_rule_version(db_session, "test_rule", "1.0", "content v1")
        publish_rule_version(db_session, v1.id, gray_ratio=1.0)
        
        v2 = create_rule_version(db_session, "test_rule", "2.0", "content v2")
        publish_rule_version(db_session, v2.id, gray_ratio=0.0)
        
        gray_strategy = db_session.query(GrayStrategy).filter(
            GrayStrategy.is_active == 1
        ).first()
        assert gray_strategy is not None
        assert gray_strategy.gray_ratio == 0.0
        
        hit_gray_count = 0
        total_requests = 100
        
        for i in range(total_requests):
            request_id = f"integration_test_{i}"
            result = evaluate_rule(db_session, "test_rule", request_id, {})
            if result.get("is_gray"):
                hit_gray_count += 1
                print(f"警告: 请求 {request_id} 在灰度比例为0时命中了新版本")
        
        assert hit_gray_count == 0, f"灰度比例为0时不应有任何请求命中新版本，但有 {hit_gray_count} 个请求命中了"


class TestRollbackAuditRecordIssue:
    """测试回滚后审计记录关联错版本的问题"""
    
    def test_rollback_audit_record_version_association(self, db_session):
        """
        【问题复现】回滚后审计记录的 rule_version_id 应该关联到回滚后生效的版本，
        而不是被回滚的版本
        """
        v1 = create_rule_version(db_session, "test_rule", "1.0", "content v1")
        publish_rule_version(db_session, v1.id, gray_ratio=1.0)
        
        v2 = create_rule_version(db_session, "test_rule", "2.0", "content v2")
        publish_rule_version(db_session, v2.id, gray_ratio=1.0)
        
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
        """
        验证审计记录能正确反映系统在回滚后的状态
        """
        v1 = create_rule_version(db_session, "test_rule", "1.0", "content v1")
        publish_rule_version(db_session, v1.id, gray_ratio=1.0)
        
        v2 = create_rule_version(db_session, "test_rule", "2.0", "content v2")
        publish_rule_version(db_session, v2.id, gray_ratio=1.0)
        
        rollback_rule(db_session, "test_rule")
        
        audit = db_session.query(AuditRecord).filter(
            AuditRecord.action == "rollback"
        ).first()
        
        from app.models import RuleVersion, RuleStatus
        current_active = db_session.query(RuleVersion).filter(
            RuleVersion.rule_name == "test_rule",
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        
        assert current_active.id == v1.id, "回滚后当前活跃版本应该是 v1"
        assert audit.rule_version_id == current_active.id, "审计记录应关联当前活跃版本"
