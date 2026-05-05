from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.exceptions import (
    InvalidRuleContentException,
    RuleNotFoundException,
    RuleVersionNotFoundException,
    VersionConflictException,
)
from app.models import Rule, RuleVersion
from app.schemas import RuleVersionCreate, RuleVersionUpdate


class RuleVersionService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create(self, data: RuleVersionCreate) -> RuleVersion:
        rule_query = select(Rule).where(Rule.id == data.rule_id)
        rule_result = await self.db.execute(rule_query)
        rule = rule_result.scalar_one_or_none()

        if not rule:
            raise RuleNotFoundException(
                message=f"规则不存在: {data.rule_id}",
                details={"rule_id": data.rule_id},
            )

        if not data.content:
            raise InvalidRuleContentException(
                message="规则内容不能为空",
                details={"rule_id": data.rule_id},
            )

        max_version_query = (
            select(RuleVersion.version)
            .where(RuleVersion.rule_id == data.rule_id)
            .order_by(RuleVersion.version.desc())
            .limit(1)
        )
        max_version_result = await self.db.execute(max_version_query)
        max_version = max_version_result.scalar_one_or_none() or 0

        new_version = max_version + 1
        content_hash = RuleVersion.calculate_hash(data.content)

        existing_query = select(RuleVersion).where(
            RuleVersion.rule_id == data.rule_id,
            RuleVersion.content_hash == content_hash,
        )
        existing_result = await self.db.execute(existing_query)
        existing_version = existing_result.scalar_one_or_none()

        if existing_version:
            raise VersionConflictException(
                message=f"规则内容与版本 {existing_version.version} 重复",
                details={
                    "rule_id": data.rule_id,
                    "existing_version": existing_version.version,
                    "content_hash": content_hash,
                },
            )

        rule_version = RuleVersion(
            rule_id=data.rule_id,
            version=new_version,
            content=data.content,
            content_hash=content_hash,
            change_log=data.change_log,
            status="draft",
            is_current=False,
            created_by=data.created_by,
        )

        self.db.add(rule_version)
        await self.db.commit()
        await self.db.refresh(rule_version)

        return rule_version

    async def get_by_id(self, version_id: str) -> RuleVersion:
        query = select(RuleVersion).where(RuleVersion.id == version_id)
        result = await self.db.execute(query)
        version = result.scalar_one_or_none()

        if not version:
            raise RuleVersionNotFoundException(
                message=f"规则版本不存在: {version_id}",
                details={"version_id": version_id},
            )

        return version

    async def get_by_rule_and_version(self, rule_id: str, version: int) -> RuleVersion:
        query = select(RuleVersion).where(
            RuleVersion.rule_id == rule_id,
            RuleVersion.version == version,
        )
        result = await self.db.execute(query)
        rule_version = result.scalar_one_or_none()

        if not rule_version:
            raise RuleVersionNotFoundException(
                message=f"规则版本不存在: rule_id={rule_id}, version={version}",
                details={"rule_id": rule_id, "version": version},
            )

        return rule_version

    async def get_current_version(self, rule_id: str) -> Optional[RuleVersion]:
        query = (
            select(RuleVersion)
            .where(
                RuleVersion.rule_id == rule_id,
                RuleVersion.is_current.is_(True),
            )
            .order_by(RuleVersion.version.desc())
            .limit(1)
        )
        result = await self.db.execute(query)
        return result.scalar_one_or_none()

    async def get_list(
        self,
        rule_id: str,
        page: int = 1,
        page_size: int = 20,
        status: Optional[str] = None,
    ) -> tuple[list[RuleVersion], int]:
        rule_query = select(Rule.id).where(Rule.id == rule_id)
        rule_result = await self.db.execute(rule_query)
        if not rule_result.scalar_one_or_none():
            raise RuleNotFoundException(
                message=f"规则不存在: {rule_id}",
                details={"rule_id": rule_id},
            )

        query = select(RuleVersion).where(RuleVersion.rule_id == rule_id)

        if status:
            query = query.where(RuleVersion.status == status)

        count_query = select(func.count()).select_from(query.subquery())
        count_result = await self.db.execute(count_query)
        total = count_result.scalar_one()

        offset = (page - 1) * page_size
        query = query.order_by(RuleVersion.version.desc()).offset(offset).limit(page_size)

        result = await self.db.execute(query)
        versions = list(result.scalars().all())

        return versions, total

    async def update(self, version_id: str, data: RuleVersionUpdate) -> RuleVersion:
        version = await self.get_by_id(version_id)

        if version.status != "draft":
            raise VersionConflictException(
                message="只能修改草稿状态的版本",
                details={"version_id": version_id, "current_status": version.status},
            )

        update_data = data.model_dump(exclude_unset=True)

        if "content" in update_data:
            update_data["content_hash"] = RuleVersion.calculate_hash(update_data["content"])

        for key, value in update_data.items():
            setattr(version, key, value)

        await self.db.commit()
        await self.db.refresh(version)

        return version

    async def publish(self, version_id: str, published_by: Optional[str] = None) -> RuleVersion:
        version = await self.get_by_id(version_id)

        if version.status not in ["draft", "rolled_back"]:
            raise VersionConflictException(
                message="只能发布草稿或已回滚状态的版本",
                details={"version_id": version_id, "current_status": version.status},
            )

        current_version = await self.get_current_version(version.rule_id)
        if current_version:
            current_version.is_current = False

        version.status = "published"
        version.is_current = True
        version.published_at = datetime.now(timezone.utc)
        if published_by:
            pass

        await self.db.commit()
        await self.db.refresh(version)

        return version

    async def mark_as_rolled_back(self, version_id: str) -> RuleVersion:
        version = await self.get_by_id(version_id)

        version.status = "rolled_back"
        version.is_current = False
        version.rolled_back_at = datetime.now(timezone.utc)

        await self.db.commit()
        await self.db.refresh(version)

        return version
