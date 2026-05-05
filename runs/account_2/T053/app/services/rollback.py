from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import (
    InvalidStateException,
    OperationFailedException,
    RollbackFailedException,
    RuleNotFoundException,
    RuleVersionNotFoundException,
    ValidationException,
)
from app.models import GrayStrategy, Rule, RuleVersion, RollbackAudit
from app.schemas import RollbackRequest, RollbackResponse
from app.services.gray_strategy import GRAY_STRATEGY_STATUS_TRANSITIONS, GrayStrategyService
from app.services.rule_version import RuleVersionService

VERSION_STATUS_TRANSITIONS: dict[str, list[str]] = {
    "draft": ["published"],
    "published": ["rolled_back", "archived"],
    "rolled_back": ["published", "archived"],
    "archived": [],
}


class RollbackService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.version_service = RuleVersionService(db)
        self.gray_service = GrayStrategyService(db)

    async def execute(self, request: RollbackRequest) -> RollbackResponse:
        rule_query = select(Rule).where(Rule.id == request.rule_id)
        rule_result = await self.db.execute(rule_query)
        rule = rule_result.scalar_one_or_none()

        if not rule:
            raise RuleNotFoundException(
                message=f"规则不存在: {request.rule_id}",
                details={"rule_id": request.rule_id},
            )

        target_version = await self.version_service.get_by_id(request.target_version_id)

        if target_version.rule_id != request.rule_id:
            raise RollbackFailedException(
                message="目标版本不属于指定的规则",
                details={
                    "rule_id": request.rule_id,
                    "target_version_id": request.target_version_id,
                    "target_version_rule_id": target_version.rule_id,
                },
            )

        if target_version.status == "draft":
            raise RollbackFailedException(
                message="不能回滚到草稿状态的版本",
                details={
                    "rule_id": request.rule_id,
                    "target_version_id": request.target_version_id,
                    "target_version_status": target_version.status,
                },
            )

        if target_version.status == "archived":
            raise InvalidStateException(
                message="不能回滚到已归档的版本",
                details={
                    "rule_id": request.rule_id,
                    "target_version_id": request.target_version_id,
                    "target_version_status": target_version.status,
                },
            )

        current_version = await self.version_service.get_current_version(request.rule_id)

        if not current_version:
            raise RollbackFailedException(
                message="当前规则没有激活的版本",
                details={"rule_id": request.rule_id},
            )

        if current_version.id == target_version.id:
            raise RollbackFailedException(
                message="目标版本已经是当前版本",
                details={
                    "rule_id": request.rule_id,
                    "current_version_id": current_version.id,
                    "target_version_id": target_version.id,
                },
            )

        self._validate_version_transition(current_version.status, "rolled_back")
        if target_version.status != "published":
            self._validate_version_transition(target_version.status, "published")

        gray_strategy = await self.gray_service.get_by_rule_id(request.rule_id)
        gray_strategy_ended = False
        gray_strategy_id = None

        if gray_strategy:
            gray_strategy_id = gray_strategy.id
            if gray_strategy.status in ["active", "paused"]:
                gray_strategy.status = "ended"
                gray_strategy.ended_at = datetime.now(timezone.utc)
                gray_strategy_ended = True

        current_version.status = "rolled_back"
        current_version.is_current = False
        current_version.rolled_back_at = datetime.now(timezone.utc)

        target_version.status = "published"
        target_version.is_current = True

        rollback_audit = RollbackAudit(
            rule_id=request.rule_id,
            from_version_id=current_version.id,
            to_version_id=target_version.id,
            from_version=current_version.version,
            to_version=target_version.version,
            reason=request.reason,
            rolled_back_by=request.rolled_back_by,
            gray_strategy_ended=gray_strategy_ended,
            gray_strategy_id=gray_strategy_id,
        )
        self.db.add(rollback_audit)

        try:
            await self.db.commit()
        except Exception as e:
            await self.db.rollback()
            raise OperationFailedException(
                message="回滚操作失败，事务已回滚",
                details={"error": str(e)},
            )

        return RollbackResponse(
            rule_id=request.rule_id,
            from_version_id=current_version.id,
            to_version_id=target_version.id,
            from_version=current_version.version,
            to_version=target_version.version,
            rolled_back_at=datetime.now(timezone.utc),
            reason=request.reason,
            rolled_back_by=request.rolled_back_by,
        )

    def _validate_version_transition(self, current_status: str, target_status: str) -> None:
        allowed_transitions = VERSION_STATUS_TRANSITIONS.get(current_status, [])
        if target_status not in allowed_transitions:
            raise InvalidStateException(
                message=f"无法从版本状态 '{current_status}' 转换到 '{target_status}'",
                details={
                    "current_status": current_status,
                    "target_status": target_status,
                    "allowed_transitions": allowed_transitions,
                },
            )

    async def get_rollback_history(
        self,
        rule_id: str,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[RuleVersion], int]:
        rule_query = select(Rule.id).where(Rule.id == rule_id)
        rule_result = await self.db.execute(rule_query)
        if not rule_result.scalar_one_or_none():
            raise RuleNotFoundException(
                message=f"规则不存在: {rule_id}",
                details={"rule_id": rule_id},
            )

        query = select(RuleVersion).where(
            RuleVersion.rule_id == rule_id,
            RuleVersion.rolled_back_at.isnot(None),
        )

        count_query = select(func.count()).select_from(query.subquery())
        count_result = await self.db.execute(count_query)
        total = count_result.scalar_one()

        offset = (page - 1) * page_size
        query = query.order_by(RuleVersion.rolled_back_at.desc()).offset(offset).limit(page_size)

        result = await self.db.execute(query)
        versions = list(result.scalars().all())

        return versions, total

    async def can_rollback_to(self, rule_id: str, version_id: str) -> dict[str, bool | str]:
        try:
            rule_query = select(Rule).where(Rule.id == rule_id)
            rule_result = await self.db.execute(rule_query)
            rule = rule_result.scalar_one_or_none()

            if not rule:
                return {
                    "can_rollback": False,
                    "reason": f"规则不存在: {rule_id}",
                }

            target_version = await self.version_service.get_by_id(version_id)

            if target_version.rule_id != rule_id:
                return {
                    "can_rollback": False,
                    "reason": "目标版本不属于指定的规则",
                }

            if target_version.status == "draft":
                return {
                    "can_rollback": False,
                    "reason": "不能回滚到草稿状态的版本",
                }

            if target_version.status == "archived":
                return {
                    "can_rollback": False,
                    "reason": "不能回滚到已归档的版本",
                }

            current_version = await self.version_service.get_current_version(rule_id)

            if not current_version:
                return {
                    "can_rollback": False,
                    "reason": "当前规则没有激活的版本",
                }

            if current_version.id == target_version.id:
                return {
                    "can_rollback": False,
                    "reason": "目标版本已经是当前版本",
                }

            return {
                "can_rollback": True,
                "current_version": current_version.version,
                "target_version": target_version.version,
            }

        except RuleVersionNotFoundException:
            return {
                "can_rollback": False,
                "reason": f"规则版本不存在: {version_id}",
            }
        except Exception as e:
            return {
                "can_rollback": False,
                "reason": str(e),
            }
