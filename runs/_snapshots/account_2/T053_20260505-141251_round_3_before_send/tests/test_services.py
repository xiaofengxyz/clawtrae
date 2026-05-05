import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import (
    GrayStrategyConflictException,
    RuleNotFoundException,
    RuleVersionNotFoundException,
    VersionConflictException,
)
from app.models import GrayStrategy, Rule, RuleVersion
from app.schemas import (
    GrayStrategyCreate,
    RuleCreate,
    RuleVersionCreate,
    RuleVersionPublish,
)
from app.services import (
    GrayStrategyService,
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
