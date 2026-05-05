import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import (
    GrayStrategyConflictException,
    InvalidStateException,
    RuleNotFoundException,
    RuleVersionNotFoundException,
    VersionConflictException,
)
from app.models import GrayStrategy, HitAudit, Rule, RuleVersion, RollbackAudit
from app.schemas import (
    GrayStrategyCreate,
    GrayStrategyType,
    HitAuditQuery,
    PaginationParams,
    RollbackRequest,
    RuleCreate,
    RuleVersionCreate,
    RuleVersionPublish,
)
from app.services import (
    GrayStrategyService,
    HitAuditService,
    RollbackService,
    RuleService,
    RuleVersionService,
)


class TestRuleService:
    @pytest.mark.asyncio
    async def test_create_rule(self, db_session: AsyncSession, sample_rule_data: dict):
        service = RuleService(db_session)
        rule = await service.create(RuleCreate(**sample_rule_data))

        assert rule.id is not None
        assert rule.name == sample_rule_data["name"]
        assert rule.description == sample_rule_data["description"]
        assert rule.category == sample_rule_data["category"]
        assert rule.status == "draft"

    @pytest.mark.asyncio
    async def test_get_rule_by_id(self, db_session: AsyncSession, sample_rule_data: dict):
        service = RuleService(db_session)
        created_rule = await service.create(RuleCreate(**sample_rule_data))

        fetched_rule = await service.get_by_id(created_rule.id)

        assert fetched_rule.id == created_rule.id
        assert fetched_rule.name == sample_rule_data["name"]

    @pytest.mark.asyncio
    async def test_get_rule_not_found(self, db_session: AsyncSession):
        service = RuleService(db_session)

        with pytest.raises(RuleNotFoundException) as exc_info:
            await service.get_by_id("non-existent-id")

        assert exc_info.value.error_code == "RULE_NOT_FOUND"

    @pytest.mark.asyncio
    async def test_list_rules(self, db_session: AsyncSession):
        service = RuleService(db_session)

        for i in range(5):
            await service.create(
                RuleCreate(
                    name=f"规则 {i}",
                    category="test_category" if i < 3 else "other_category",
                )
            )

        rules, total = await service.get_list(page=1, page_size=10)
        assert total == 5
        assert len(rules) == 5

        rules, total = await service.get_list(page=1, page_size=10, category="test_category")
        assert total == 3


class TestRuleVersionService:
    @pytest.mark.asyncio
    async def test_create_version(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
                change_log="初始版本",
                created_by="test_user",
            )
        )

        assert version.id is not None
        assert version.version == 1
        assert version.content == sample_rule_content
        assert version.status == "draft"
        assert version.is_current is False

    @pytest.mark.asyncio
    async def test_create_version_duplicate_content(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
                change_log="初始版本",
            )
        )

        with pytest.raises(VersionConflictException) as exc_info:
            await version_service.create(
                RuleVersionCreate(
                    rule_id=rule.id,
                    content=sample_rule_content,
                    change_log="重复版本",
                )
            )

        assert exc_info.value.error_code == "VERSION_CONFLICT"

    @pytest.mark.asyncio
    async def test_publish_version(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )

        published_version = await version_service.publish(version.id, "test_user")

        assert published_version.status == "published"
        assert published_version.is_current is True
        assert published_version.published_at is not None

    @pytest.mark.asyncio
    async def test_get_current_version(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        current = await version_service.get_current_version(rule.id)
        assert current is None

        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )
        await version_service.publish(version.id)

        current = await version_service.get_current_version(rule.id)
        assert current is not None
        assert current.id == version.id
        assert current.is_current is True


class TestGrayStrategyService:
    @pytest.mark.asyncio
    async def test_create_gray_strategy(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        gray_service = GrayStrategyService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule.id,
            "rule_version_id": version.id,
        }
        strategy = await gray_service.create(GrayStrategyCreate(**strategy_data))

        assert strategy.id is not None
        assert strategy.rule_id == rule.id
        assert strategy.rule_version_id == version.id
        assert strategy.status == "active"

    @pytest.mark.asyncio
    async def test_create_duplicate_gray_strategy(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        gray_service = GrayStrategyService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule.id,
            "rule_version_id": version.id,
        }
        await gray_service.create(GrayStrategyCreate(**strategy_data))

        with pytest.raises(GrayStrategyConflictException) as exc_info:
            await gray_service.create(GrayStrategyCreate(**strategy_data))

        assert exc_info.value.error_code == "GRAY_STRATEGY_CONFLICT"

    @pytest.mark.asyncio
    async def test_should_route_to_gray_percentage(
        self,
        db_session: AsyncSession,
    ):
        gray_service = GrayStrategyService(db_session)

        class MockStrategy:
            strategy_type = "percentage"
            traffic_percentage = 50.0
            user_ids = None
            user_tags = None
            region_codes = None
            custom_conditions = None

        strategy = MockStrategy()

        results = [
            await gray_service.should_route_to_gray(strategy, user_id=f"user_{i}")
            for i in range(100)
        ]

        true_count = sum(1 for r in results if r)
        assert 30 <= true_count <= 70

    @pytest.mark.asyncio
    async def test_should_route_to_gray_user_list(
        self,
        db_session: AsyncSession,
    ):
        gray_service = GrayStrategyService(db_session)

        class MockStrategy:
            strategy_type = "user_list"
            traffic_percentage = None
            user_ids = ["user_1", "user_2", "user_3"]
            user_tags = None
            region_codes = None
            custom_conditions = None

        strategy = MockStrategy()

        assert await gray_service.should_route_to_gray(strategy, user_id="user_1") is True
        assert await gray_service.should_route_to_gray(strategy, user_id="user_4") is False
        assert await gray_service.should_route_to_gray(strategy, user_id=None) is False

    @pytest.mark.asyncio
    async def test_pause_and_resume_strategy(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        gray_service = GrayStrategyService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule.id,
            "rule_version_id": version.id,
        }
        strategy = await gray_service.create(GrayStrategyCreate(**strategy_data))

        assert strategy.status == "active"

        paused = await gray_service.pause(strategy.id)
        assert paused.status == "paused"

        resumed = await gray_service.resume(strategy.id)
        assert resumed.status == "active"

    @pytest.mark.asyncio
    async def test_end_strategy(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        gray_service = GrayStrategyService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule.id,
            "rule_version_id": version.id,
        }
        strategy = await gray_service.create(GrayStrategyCreate(**strategy_data))

        ended = await gray_service.end(strategy.id)
        assert ended.status == "ended"
        assert ended.ended_at is not None

    @pytest.mark.asyncio
    async def test_gray_strategy_boundary_zero_percentage(
        self,
        db_session: AsyncSession,
    ):
        gray_service = GrayStrategyService(db_session)

        class MockStrategyZero:
            strategy_type = "percentage"
            traffic_percentage = 0.0
            user_ids = None
            user_tags = None
            region_codes = None
            custom_conditions = None

        class MockStrategyFull:
            strategy_type = "percentage"
            traffic_percentage = 100.0
            user_ids = None
            user_tags = None
            region_codes = None
            custom_conditions = None

        strategy_zero = MockStrategyZero()
        strategy_full = MockStrategyFull()

        for i in range(50):
            result = await gray_service.should_route_to_gray(strategy_zero, user_id=f"user_{i}")
            assert result is False

        for i in range(50):
            result = await gray_service.should_route_to_gray(strategy_full, user_id=f"user_{i}")
            assert result is True

    @pytest.mark.asyncio
    async def test_gray_strategy_status_transition_invalid(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
        sample_gray_strategy_data: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        gray_service = GrayStrategyService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )

        strategy_data = {
            **sample_gray_strategy_data,
            "rule_id": rule.id,
            "rule_version_id": version.id,
        }
        strategy = await gray_service.create(GrayStrategyCreate(**strategy_data))

        ended = await gray_service.end(strategy.id)
        assert ended.status == "ended"

        with pytest.raises(InvalidStateException) as exc_info:
            await gray_service.pause(ended.id)

        assert exc_info.value.error_code == "INVALID_STATE"

        with pytest.raises(InvalidStateException) as exc_info:
            await gray_service.resume(ended.id)

        assert exc_info.value.error_code == "INVALID_STATE"

    @pytest.mark.asyncio
    async def test_validate_strategy_boundaries(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        gray_service = GrayStrategyService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=sample_rule_content,
            )
        )

        strategy_zero = GrayStrategyCreate(
            rule_id=rule.id,
            rule_version_id=version.id,
            strategy_type="percentage",
            traffic_percentage=0.0,
        )
        strategy = await gray_service.create(strategy_zero)

        validation = await gray_service.validate_strategy_boundaries(strategy)
        assert validation["is_valid"] is True
        assert len(validation["warnings"]) > 0
        assert "流量百分比为0" in validation["warnings"][0]

        strategy_full = GrayStrategyCreate(
            rule_id=rule.id,
            rule_version_id=version.id,
            strategy_type="user_list",
            user_ids=[],
        )
        await gray_service.end(strategy.id)

        with pytest.raises(Exception):
            await gray_service.create(strategy_full)


class TestRollbackService:
    @pytest.mark.asyncio
    async def test_execute_rollback(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        rollback_service = RollbackService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        v1_content = {**sample_rule_content, "version": "v1"}
        v1 = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=v1_content,
                change_log="版本1",
            )
        )
        await version_service.publish(v1.id)

        v2_content = {**sample_rule_content, "version": "v2"}
        v2 = await version_service.create(
            RuleVersionCreate(
                rule_id=rule.id,
                content=v2_content,
                change_log="版本2",
            )
        )
        await version_service.publish(v2.id)

        current = await version_service.get_current_version(rule.id)
        assert current.id == v2.id

        rollback_request = RollbackRequest(
            rule_id=rule.id,
            target_version_id=v1.id,
            reason="发现问题需要回滚",
            rolled_back_by="test_user",
        )
        response = await rollback_service.execute(rollback_request)

        assert response.from_version_id == v2.id
        assert response.to_version_id == v1.id
        assert response.rolled_back_by == "test_user"

        current_after = await version_service.get_current_version(rule.id)
        assert current_after.id == v1.id
        assert current_after.status == "published"

        v2_updated = await version_service.get_by_id(v2.id)
        assert v2_updated.status == "rolled_back"
        assert v2_updated.is_current is False

    @pytest.mark.asyncio
    async def test_rollback_audit_created(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        rollback_service = RollbackService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        v1 = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )
        await version_service.publish(v1.id)

        v2_content = {**sample_rule_content, "version": "v2"}
        v2 = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=v2_content)
        )
        await version_service.publish(v2.id)

        rollback_request = RollbackRequest(
            rule_id=rule.id,
            target_version_id=v1.id,
            reason="测试回滚审计",
            rolled_back_by="audit_user",
        )
        await rollback_service.execute(rollback_request)

        query = select(RollbackAudit).where(RollbackAudit.rule_id == rule.id)
        result = await db_session.execute(query)
        rollback_audit = result.scalar_one_or_none()

        assert rollback_audit is not None
        assert rollback_audit.from_version_id == v2.id
        assert rollback_audit.to_version_id == v1.id
        assert rollback_audit.reason == "测试回滚审计"
        assert rollback_audit.rolled_back_by == "audit_user"

    @pytest.mark.asyncio
    async def test_rollback_with_gray_strategy(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        gray_service = GrayStrategyService(db_session)
        rollback_service = RollbackService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        v1 = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )
        await version_service.publish(v1.id)

        v2_content = {**sample_rule_content, "version": "v2"}
        v2 = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=v2_content)
        )
        await version_service.publish(v2.id)

        gray_strategy = await gray_service.create(
            GrayStrategyCreate(
                rule_id=rule.id,
                rule_version_id=v2.id,
                strategy_type="percentage",
                traffic_percentage=50.0,
            )
        )

        assert gray_strategy.status == "active"

        rollback_request = RollbackRequest(
            rule_id=rule.id,
            target_version_id=v1.id,
            reason="灰度版本有问题",
            rolled_back_by="operator",
        )
        await rollback_service.execute(rollback_request)

        gray_strategy_after = await gray_service.get_by_id(gray_strategy.id)
        assert gray_strategy_after.status == "ended"

        query = select(RollbackAudit).where(RollbackAudit.rule_id == rule.id)
        result = await db_session.execute(query)
        rollback_audit = result.scalar_one_or_none()

        assert rollback_audit.gray_strategy_ended is True
        assert rollback_audit.gray_strategy_id == gray_strategy.id

    @pytest.mark.asyncio
    async def test_can_rollback_to(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        rollback_service = RollbackService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        v1 = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )
        await version_service.publish(v1.id)

        v2_content = {**sample_rule_content, "version": "v2"}
        v2 = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=v2_content)
        )
        await version_service.publish(v2.id)

        result = await rollback_service.can_rollback_to(rule.id, v1.id)
        assert result["can_rollback"] is True

        result_same = await rollback_service.can_rollback_to(rule.id, v2.id)
        assert result_same["can_rollback"] is False

        result_not_found = await rollback_service.can_rollback_to("non-existent", v1.id)
        assert result_not_found["can_rollback"] is False


class TestHitAuditService:
    @pytest.mark.asyncio
    async def test_create_audit(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        audit_service = HitAuditService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )

        audit = await audit_service.create(
            rule_version_id=version.id,
            request_id="test-request-123",
            user_id="user_001",
            user_tags=["vip", "new"],
            region_code="CN-SH",
            request_data={"amount": 1000, "action": "transfer"},
            hit_result={"type": "score_based", "total_score": 60},
            is_hit=True,
            hit_score=60.0,
            execution_time_ms=15.5,
            error_message=None,
            is_gray_traffic=False,
        )

        assert audit.id is not None
        assert audit.rule_version_id == version.id
        assert audit.request_id == "test-request-123"
        assert audit.user_id == "user_001"
        assert audit.is_hit is True
        assert audit.hit_score == 60.0
        assert audit.is_gray_traffic is False

    @pytest.mark.asyncio
    async def test_get_audit_by_id(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        audit_service = HitAuditService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )
        await version_service.publish(version.id)

        audit = await audit_service.create(
            rule_version_id=version.id,
            request_id="test-get-by-id",
            user_id="user_002",
            user_tags=None,
            region_code=None,
            request_data={"test": "data"},
            hit_result=None,
            is_hit=False,
            hit_score=None,
            execution_time_ms=5.0,
            error_message=None,
            is_gray_traffic=False,
        )

        fetched = await audit_service.get_by_id(audit.id)
        assert fetched.id == audit.id
        assert fetched.request_id == "test-get-by-id"

    @pytest.mark.asyncio
    async def test_list_audits(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        audit_service = HitAuditService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )

        for i in range(15):
            await audit_service.create(
                rule_version_id=version.id,
                request_id=f"req-{i}",
                user_id=f"user-{i}",
                user_tags=None,
                region_code=None,
                request_data={"index": i},
                hit_result=None,
                is_hit=i % 2 == 0,
                hit_score=float(i * 10) if i % 2 == 0 else None,
                execution_time_ms=float(i),
                error_message=None,
                is_gray_traffic=i < 5,
            )

        query_params = HitAuditQuery()
        pagination = PaginationParams(page=1, page_size=10)

        audits, total = await audit_service.get_list(query_params, pagination)

        assert total == 15
        assert len(audits) == 10

        query_params_hit = HitAuditQuery(is_hit=True)
        audits_hit, total_hit = await audit_service.get_list(query_params_hit, pagination)
        assert total_hit == 8

        query_params_gray = HitAuditQuery(is_gray_traffic=True)
        audits_gray, total_gray = await audit_service.get_list(query_params_gray, pagination)
        assert total_gray == 5

    @pytest.mark.asyncio
    async def test_get_statistics(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        audit_service = HitAuditService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )

        for i in range(20):
            await audit_service.create(
                rule_version_id=version.id,
                request_id=f"stat-req-{i}",
                user_id=f"user-{i}",
                user_tags=None,
                region_code=None,
                request_data={},
                hit_result=None,
                is_hit=i % 4 == 0,
                hit_score=50.0 if i % 4 == 0 else None,
                execution_time_ms=10.0 + i,
                error_message=None,
                is_gray_traffic=i % 2 == 0,
            )

        stats = await audit_service.get_statistics()

        assert stats["total_requests"] == 20
        assert stats["hit_count"] == 5
        assert stats["hit_rate"] == 0.25
        assert stats["gray_traffic_count"] == 10
        assert stats["gray_traffic_ratio"] == 0.5
        assert stats["avg_execution_time_ms"] > 0

    @pytest.mark.asyncio
    async def test_get_by_request_id(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
        sample_rule_content: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)
        audit_service = HitAuditService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))
        version = await version_service.create(
            RuleVersionCreate(rule_id=rule.id, content=sample_rule_content)
        )

        target_request_id = "shared-request-id"

        for i in range(3):
            await audit_service.create(
                rule_version_id=version.id,
                request_id=target_request_id,
                user_id=f"user-{i}",
                user_tags=None,
                region_code=None,
                request_data={"seq": i},
                hit_result=None,
                is_hit=False,
                hit_score=None,
                execution_time_ms=5.0,
                error_message=None,
                is_gray_traffic=False,
            )

        await audit_service.create(
            rule_version_id=version.id,
            request_id="other-request-id",
            user_id="user-other",
            user_tags=None,
            region_code=None,
            request_data={},
            hit_result=None,
            is_hit=False,
            hit_score=None,
            execution_time_ms=5.0,
            error_message=None,
            is_gray_traffic=False,
        )

        audits = await audit_service.get_by_request_id(target_request_id)

        assert len(audits) == 3
        for audit in audits:
            assert audit.request_id == target_request_id


class TestEmptyStateHandling:
    @pytest.mark.asyncio
    async def test_empty_rules_list(
        self,
        db_session: AsyncSession,
    ):
        rule_service = RuleService(db_session)

        rules, total = await rule_service.get_list(page=1, page_size=10)

        assert total == 0
        assert len(rules) == 0

    @pytest.mark.asyncio
    async def test_empty_versions_list(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
    ):
        rule_service = RuleService(db_session)
        version_service = RuleVersionService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        versions, total = await version_service.get_list(rule_id=rule.id, page=1, page_size=10)

        assert total == 0
        assert len(versions) == 0

    @pytest.mark.asyncio
    async def test_empty_gray_strategies_list(
        self,
        db_session: AsyncSession,
    ):
        gray_service = GrayStrategyService(db_session)

        strategies, total = await gray_service.get_list(page=1, page_size=10)

        assert total == 0
        assert len(strategies) == 0

    @pytest.mark.asyncio
    async def test_empty_audits_list(
        self,
        db_session: AsyncSession,
    ):
        audit_service = HitAuditService(db_session)

        query_params = HitAuditQuery()
        pagination = PaginationParams(page=1, page_size=10)

        audits, total = await audit_service.get_list(query_params, pagination)

        assert total == 0
        assert len(audits) == 0

    @pytest.mark.asyncio
    async def test_empty_rollback_history(
        self,
        db_session: AsyncSession,
        sample_rule_data: dict,
    ):
        rule_service = RuleService(db_session)
        rollback_service = RollbackService(db_session)

        rule = await rule_service.create(RuleCreate(**sample_rule_data))

        versions, total = await rollback_service.get_rollback_history(
            rule_id=rule.id, page=1, page_size=10)

        assert total == 0
        assert len(versions) == 0
