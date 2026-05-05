from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.exceptions import RuleNotFoundException
from app.models import Rule, RuleVersion
from app.schemas import RuleCreate, RuleUpdate, RuleVersionStatus


class RuleService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create(self, data: RuleCreate) -> Rule:
        rule = Rule(
            name=data.name,
            description=data.description,
            category=data.category,
            status="draft",
            created_by=data.created_by,
        )
        self.db.add(rule)
        await self.db.commit()
        await self.db.refresh(rule)
        return rule

    async def get_by_id(self, rule_id: str, with_versions: bool = False) -> Rule:
        query = select(Rule).where(Rule.id == rule_id)
        if with_versions:
            query = query.options(selectinload(Rule.versions))

        result = await self.db.execute(query)
        rule = result.scalar_one_or_none()

        if not rule:
            raise RuleNotFoundException(
                message=f"规则不存在: {rule_id}",
                details={"rule_id": rule_id},
            )

        return rule

    async def get_list(
        self,
        page: int = 1,
        page_size: int = 20,
        category: Optional[str] = None,
        status: Optional[str] = None,
    ) -> tuple[list[Rule], int]:
        query = select(Rule)

        if category:
            query = query.where(Rule.category == category)
        if status:
            query = query.where(Rule.status == status)

        count_query = select(func.count()).select_from(query.subquery())
        count_result = await self.db.execute(count_query)
        total = count_result.scalar_one()

        offset = (page - 1) * page_size
        query = query.order_by(Rule.updated_at.desc()).offset(offset).limit(page_size)

        result = await self.db.execute(query)
        rules = list(result.scalars().all())

        for rule in rules:
            await self._attach_current_version(rule)

        return rules, total

    async def update(self, rule_id: str, data: RuleUpdate) -> Rule:
        rule = await self.get_by_id(rule_id)

        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(rule, key, value)

        await self.db.commit()
        await self.db.refresh(rule)
        await self._attach_current_version(rule)
        return rule

    async def delete(self, rule_id: str) -> None:
        rule = await self.get_by_id(rule_id)
        await self.db.delete(rule)
        await self.db.commit()

    async def _attach_current_version(self, rule: Rule) -> None:
        query = (
            select(RuleVersion)
            .where(
                RuleVersion.rule_id == rule.id,
                RuleVersion.is_current.is_(True),
            )
            .order_by(RuleVersion.version.desc())
            .limit(1)
        )
        result = await self.db.execute(query)
        current_version = result.scalar_one_or_none()

        if current_version:
            rule.current_version = current_version  # type: ignore[attr-defined]
        else:
            rule.current_version = None  # type: ignore[attr-defined]
