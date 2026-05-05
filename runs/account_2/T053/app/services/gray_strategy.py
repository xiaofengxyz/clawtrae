import hashlib
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.exceptions import (
    GrayStrategyConflictException,
    GrayStrategyNotFoundException,
    InvalidGrayStrategyException,
    InvalidStateException,
    RuleNotFoundException,
    RuleVersionNotFoundException,
    ValidationException,
)
from app.models import GrayStrategy, Rule, RuleVersion
from app.schemas import GrayStrategyCreate, GrayStrategyUpdate, GrayStrategyType

GRAY_STRATEGY_STATUS_TRANSITIONS: dict[str, list[str]] = {
    "active": ["paused", "ended"],
    "paused": ["active", "ended"],
    "ended": [],
}


class GrayStrategyService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create(self, data: GrayStrategyCreate) -> GrayStrategy:
        rule_query = select(Rule).where(Rule.id == data.rule_id)
        rule_result = await self.db.execute(rule_query)
        rule = rule_result.scalar_one_or_none()

        if not rule:
            raise RuleNotFoundException(
                message=f"规则不存在: {data.rule_id}",
                details={"rule_id": data.rule_id},
            )

        version_query = select(RuleVersion).where(RuleVersion.id == data.rule_version_id)
        version_result = await self.db.execute(version_query)
        version = version_result.scalar_one_or_none()

        if not version:
            raise RuleVersionNotFoundException(
                message=f"规则版本不存在: {data.rule_version_id}",
                details={"rule_version_id": data.rule_version_id},
            )

        if version.rule_id != data.rule_id:
            raise InvalidGrayStrategyException(
                message="规则版本不属于指定的规则",
                details={
                    "rule_id": data.rule_id,
                    "rule_version_id": data.rule_version_id,
                    "version_rule_id": version.rule_id,
                },
            )

        existing_query = select(GrayStrategy).where(
            GrayStrategy.rule_id == data.rule_id,
            GrayStrategy.status == "active",
        )
        existing_result = await self.db.execute(existing_query)
        existing_strategy = existing_result.scalar_one_or_none()

        if existing_strategy:
            raise GrayStrategyConflictException(
                message="该规则已有活跃的灰度策略",
                details={
                    "rule_id": data.rule_id,
                    "existing_strategy_id": existing_strategy.id,
                },
            )

        self._validate_strategy(data)

        strategy = GrayStrategy(
            rule_id=data.rule_id,
            rule_version_id=data.rule_version_id,
            strategy_type=data.strategy_type,
            traffic_percentage=data.traffic_percentage,
            user_ids=data.user_ids,
            user_tags=data.user_tags,
            region_codes=data.region_codes,
            custom_conditions=data.custom_conditions,
            status="active",
            started_at=datetime.now(timezone.utc),
            created_by=data.created_by,
        )

        self.db.add(strategy)
        await self.db.commit()
        await self.db.refresh(strategy)

        return strategy

    def _validate_strategy(self, data: GrayStrategyCreate) -> None:
        strategy_type: GrayStrategyType = data.strategy_type

        if strategy_type == "percentage":
            if data.traffic_percentage is None or data.traffic_percentage < 0 or data.traffic_percentage > 100:
                raise InvalidGrayStrategyException(
                    message="百分比策略必须指定0-100之间的流量百分比",
                    details={"traffic_percentage": data.traffic_percentage},
                )

        elif strategy_type == "user_list":
            if not data.user_ids:
                raise InvalidGrayStrategyException(
                    message="用户列表策略必须指定用户ID列表",
                    details={},
                )

        elif strategy_type == "user_tag":
            if not data.user_tags:
                raise InvalidGrayStrategyException(
                    message="用户标签策略必须指定用户标签列表",
                    details={},
                )

        elif strategy_type == "region":
            if not data.region_codes:
                raise InvalidGrayStrategyException(
                    message="地区策略必须指定地区代码列表",
                    details={},
                )

        elif strategy_type == "custom":
            if not data.custom_conditions:
                raise InvalidGrayStrategyException(
                    message="自定义策略必须指定自定义条件",
                    details={},
                )

    async def get_by_id(self, strategy_id: str) -> GrayStrategy:
        query = select(GrayStrategy).where(GrayStrategy.id == strategy_id)
        result = await self.db.execute(query)
        strategy = result.scalar_one_or_none()

        if not strategy:
            raise GrayStrategyNotFoundException(
                message=f"灰度策略不存在: {strategy_id}",
                details={"strategy_id": strategy_id},
            )

        return strategy

    async def get_by_rule_id(self, rule_id: str) -> Optional[GrayStrategy]:
        query = select(GrayStrategy).where(
            GrayStrategy.rule_id == rule_id,
            GrayStrategy.status == "active",
        )
        result = await self.db.execute(query)
        return result.scalar_one_or_none()

    async def get_list(
        self,
        page: int = 1,
        page_size: int = 20,
        rule_id: Optional[str] = None,
        status: Optional[str] = None,
    ) -> tuple[list[GrayStrategy], int]:
        query = select(GrayStrategy)

        if rule_id:
            query = query.where(GrayStrategy.rule_id == rule_id)
        if status:
            query = query.where(GrayStrategy.status == status)

        count_query = select(func.count()).select_from(query.subquery())
        count_result = await self.db.execute(count_query)
        total = count_result.scalar_one()

        offset = (page - 1) * page_size
        query = query.order_by(GrayStrategy.created_at.desc()).offset(offset).limit(page_size)

        result = await self.db.execute(query)
        strategies = list(result.scalars().all())

        return strategies, total

    async def update(self, strategy_id: str, data: GrayStrategyUpdate) -> GrayStrategy:
        strategy = await self.get_by_id(strategy_id)

        if strategy.status != "active":
            raise GrayStrategyConflictException(
                message="只能修改活跃状态的灰度策略",
                details={"strategy_id": strategy_id, "current_status": strategy.status},
            )

        update_data = data.model_dump(exclude_unset=True)

        if "traffic_percentage" in update_data:
            traffic_percentage = update_data["traffic_percentage"]
            if traffic_percentage is not None:
                if traffic_percentage < 0 or traffic_percentage > 100:
                    raise InvalidGrayStrategyException(
                        message="百分比策略必须指定0-100之间的流量百分比",
                        details={"traffic_percentage": traffic_percentage},
                    )

        for key, value in update_data.items():
            setattr(strategy, key, value)

        await self.db.commit()
        await self.db.refresh(strategy)

        return strategy

    async def pause(self, strategy_id: str) -> GrayStrategy:
        strategy = await self.get_by_id(strategy_id)
        self._validate_status_transition(strategy.status, "paused")

        strategy.status = "paused"
        await self.db.commit()
        await self.db.refresh(strategy)

        return strategy

    async def resume(self, strategy_id: str) -> GrayStrategy:
        strategy = await self.get_by_id(strategy_id)
        self._validate_status_transition(strategy.status, "active")

        strategy.status = "active"
        await self.db.commit()
        await self.db.refresh(strategy)

        return strategy

    async def end(self, strategy_id: str) -> GrayStrategy:
        strategy = await self.get_by_id(strategy_id)

        if strategy.status == "ended":
            return strategy

        self._validate_status_transition(strategy.status, "ended")

        strategy.status = "ended"
        strategy.ended_at = datetime.now(timezone.utc)
        await self.db.commit()
        await self.db.refresh(strategy)

        return strategy

    def _validate_status_transition(self, current_status: str, target_status: str) -> None:
        allowed_transitions = GRAY_STRATEGY_STATUS_TRANSITIONS.get(current_status, [])
        if target_status not in allowed_transitions:
            raise InvalidStateException(
                message=f"无法从状态 '{current_status}' 转换到 '{target_status}'",
                details={
                    "current_status": current_status,
                    "target_status": target_status,
                    "allowed_transitions": allowed_transitions,
                },
            )

    async def validate_strategy_boundaries(self, strategy: GrayStrategy) -> dict[str, Any]:
        issues: list[str] = []
        warnings: list[str] = []

        if strategy.strategy_type == "percentage":
            if strategy.traffic_percentage is None:
                issues.append("百分比策略缺少流量百分比配置")
            else:
                if strategy.traffic_percentage <= 0:
                    warnings.append("流量百分比为0，所有流量都不会进入灰度")
                elif strategy.traffic_percentage >= 100:
                    warnings.append("流量百分比为100%，所有流量都将进入灰度")

        elif strategy.strategy_type == "user_list":
            if not strategy.user_ids:
                issues.append("用户列表策略缺少用户ID列表")
            elif len(strategy.user_ids) == 0:
                warnings.append("用户列表为空，没有用户会进入灰度")

        elif strategy.strategy_type == "user_tag":
            if not strategy.user_tags:
                issues.append("用户标签策略缺少用户标签列表")
            elif len(strategy.user_tags) == 0:
                warnings.append("用户标签列表为空，没有用户会进入灰度")

        elif strategy.strategy_type == "region":
            if not strategy.region_codes:
                issues.append("地区策略缺少地区代码列表")
            elif len(strategy.region_codes) == 0:
                warnings.append("地区代码列表为空，没有地区会进入灰度")

        elif strategy.strategy_type == "custom":
            if not strategy.custom_conditions:
                issues.append("自定义策略缺少自定义条件")
            elif len(strategy.custom_conditions) == 0:
                warnings.append("自定义条件为空，没有请求会进入灰度")

        if strategy.status == "active" and strategy.ended_at is not None:
            issues.append("活跃策略不应有结束时间")

        return {
            "is_valid": len(issues) == 0,
            "issues": issues,
            "warnings": warnings,
        }

    async def should_route_to_gray(
        self,
        strategy: GrayStrategy,
        user_id: Optional[str] = None,
        user_tags: Optional[list[str]] = None,
        region_code: Optional[str] = None,
        request_data: Optional[dict[str, Any]] = None,
    ) -> bool:
        strategy_type: str = strategy.strategy_type

        if strategy_type == "percentage":
            return self._check_percentage(strategy, user_id, request_data)

        elif strategy_type == "user_list":
            return self._check_user_list(strategy, user_id)

        elif strategy_type == "user_tag":
            return self._check_user_tag(strategy, user_tags)

        elif strategy_type == "region":
            return self._check_region(strategy, region_code)

        elif strategy_type == "custom":
            return self._check_custom(strategy, request_data)

        return False

    def _check_percentage(
        self,
        strategy: GrayStrategy,
        user_id: Optional[str],
        request_data: Optional[dict[str, Any]],
    ) -> bool:
        if strategy.traffic_percentage is None:
            return False

        if strategy.traffic_percentage >= 100.0 - 1e-9:
            return True
        if strategy.traffic_percentage <= 1e-9:
            return False

        hash_key: str = user_id or str(request_data) or str(datetime.now(timezone.utc).microsecond)
        hash_value = int(hashlib.sha256(hash_key.encode("utf-8")).hexdigest(), 16)
        percentage = (hash_value % 10000) / 100.0

        return percentage < strategy.traffic_percentage

    def _check_user_list(self, strategy: GrayStrategy, user_id: Optional[str]) -> bool:
        if not user_id or not strategy.user_ids:
            return False
        return user_id in strategy.user_ids

    def _check_user_tag(self, strategy: GrayStrategy, user_tags: Optional[list[str]]) -> bool:
        if not user_tags or not strategy.user_tags:
            return False
        return any(tag in strategy.user_tags for tag in user_tags)

    def _check_region(self, strategy: GrayStrategy, region_code: Optional[str]) -> bool:
        if not region_code or not strategy.region_codes:
            return False
        return region_code in strategy.region_codes

    def _check_custom(self, strategy: GrayStrategy, request_data: Optional[dict[str, Any]]) -> bool:
        if not request_data or not strategy.custom_conditions:
            return False

        conditions = strategy.custom_conditions
        return self._evaluate_conditions(conditions, request_data)

    def _evaluate_conditions(self, conditions: dict[str, Any], data: dict[str, Any]) -> bool:
        for key, expected_value in conditions.items():
            actual_value = self._get_nested_value(data, key)

            if isinstance(expected_value, dict):
                if "$in" in expected_value:
                    if actual_value not in expected_value["$in"]:
                        return False
                elif "$gt" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value > expected_value["$gt"]):
                        return False
                elif "$gte" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value >= expected_value["$gte"]):
                        return False
                elif "$lt" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value < expected_value["$lt"]):
                        return False
                elif "$lte" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value <= expected_value["$lte"]):
                        return False
                elif "$contains" in expected_value:
                    if not (isinstance(actual_value, str) and expected_value["$contains"] in actual_value):
                        return False
            else:
                if actual_value != expected_value:
                    return False

        return True

    def _get_nested_value(self, data: dict[str, Any], key: str) -> Any:
        keys = key.split(".")
        value: Any = data

        for k in keys:
            if isinstance(value, dict) and k in value:
                value = value[k]
            else:
                return None

        return value
