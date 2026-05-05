from datetime import datetime
from typing import Any, Optional

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.exceptions import HitAuditNotFoundException
from app.models import HitAudit, RuleVersion
from app.schemas import HitAuditQuery, PaginationParams


class HitAuditService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create(
        self,
        rule_version_id: str,
        request_id: Optional[str],
        user_id: Optional[str],
        user_tags: Optional[list[str]],
        region_code: Optional[str],
        request_data: Optional[dict[str, Any]],
        hit_result: Optional[dict[str, Any]],
        is_hit: bool,
        hit_score: Optional[float],
        execution_time_ms: float,
        error_message: Optional[str],
        is_gray_traffic: bool,
    ) -> HitAudit:
        audit = HitAudit(
            rule_version_id=rule_version_id,
            request_id=request_id,
            user_id=user_id,
            user_tags=user_tags,
            region_code=region_code,
            request_data=request_data,
            hit_result=hit_result,
            is_hit=is_hit,
            hit_score=hit_score,
            execution_time_ms=execution_time_ms,
            error_message=error_message,
            is_gray_traffic=is_gray_traffic,
        )

        self.db.add(audit)
        await self.db.commit()
        await self.db.refresh(audit)

        return audit

    async def get_by_id(self, audit_id: str) -> HitAudit:
        query = (
            select(HitAudit)
            .options(
                selectinload(HitAudit.rule_version).selectinload(RuleVersion.rule),
            )
            .where(HitAudit.id == audit_id)
        )
        result = await self.db.execute(query)
        audit = result.scalar_one_or_none()

        if not audit:
            raise HitAuditNotFoundException(
                message=f"命中记录不存在: {audit_id}",
                details={"audit_id": audit_id},
            )

        return audit

    async def get_list(
        self,
        query_params: HitAuditQuery,
        pagination: PaginationParams,
    ) -> tuple[list[HitAudit], int]:
        query = select(HitAudit).options(
            selectinload(HitAudit.rule_version).selectinload(RuleVersion.rule),
        )

        conditions = []

        if query_params.rule_id:
            query = query.join(HitAudit.rule_version).where(RuleVersion.rule_id == query_params.rule_id)

        if query_params.rule_version_id:
            conditions.append(HitAudit.rule_version_id == query_params.rule_version_id)

        if query_params.request_id:
            conditions.append(HitAudit.request_id == query_params.request_id)

        if query_params.user_id:
            conditions.append(HitAudit.user_id == query_params.user_id)

        if query_params.is_hit is not None:
            conditions.append(HitAudit.is_hit == query_params.is_hit)

        if query_params.is_gray_traffic is not None:
            conditions.append(HitAudit.is_gray_traffic == query_params.is_gray_traffic)

        if query_params.start_time:
            conditions.append(HitAudit.created_at >= query_params.start_time)

        if query_params.end_time:
            conditions.append(HitAudit.created_at <= query_params.end_time)

        if conditions:
            query = query.where(and_(*conditions))

        count_query = select(func.count()).select_from(query.subquery())
        count_result = await self.db.execute(count_query)
        total = count_result.scalar_one()

        offset = (pagination.page - 1) * pagination.page_size
        query = query.order_by(HitAudit.created_at.desc()).offset(offset).limit(pagination.page_size)

        result = await self.db.execute(query)
        audits = list(result.scalars().all())

        return audits, total

    async def get_statistics(
        self,
        rule_id: Optional[str] = None,
        rule_version_id: Optional[str] = None,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
    ) -> dict[str, Any]:
        from sqlalchemy import func

        base_query = select(
            func.count().label("total_requests"),
            func.sum(HitAudit.is_hit.cast(Integer)).label("hit_count"),
            func.avg(HitAudit.execution_time_ms).label("avg_execution_time"),
            func.sum(HitAudit.is_gray_traffic.cast(Integer)).label("gray_traffic_count"),
        )

        conditions = []

        if rule_version_id:
            conditions.append(HitAudit.rule_version_id == rule_version_id)

        if start_time:
            conditions.append(HitAudit.created_at >= start_time)

        if end_time:
            conditions.append(HitAudit.created_at <= end_time)

        if conditions:
            base_query = base_query.where(and_(*conditions))

        if rule_id:
            base_query = base_query.join(HitAudit.rule_version).where(RuleVersion.rule_id == rule_id)

        result = await self.db.execute(base_query)
        row = result.one()

        total_requests = row.total_requests or 0
        hit_count = row.hit_count or 0
        gray_traffic_count = row.gray_traffic_count or 0

        return {
            "total_requests": total_requests,
            "hit_count": hit_count,
            "hit_rate": hit_count / total_requests if total_requests > 0 else 0.0,
            "avg_execution_time_ms": float(row.avg_execution_time) if row.avg_execution_time else 0.0,
            "gray_traffic_count": gray_traffic_count,
            "gray_traffic_ratio": gray_traffic_count / total_requests if total_requests > 0 else 0.0,
        }

    async def get_by_request_id(self, request_id: str) -> list[HitAudit]:
        query = (
            select(HitAudit)
            .options(
                selectinload(HitAudit.rule_version).selectinload(RuleVersion.rule),
            )
            .where(HitAudit.request_id == request_id)
            .order_by(HitAudit.created_at.desc())
        )
        result = await self.db.execute(query)
        return list(result.scalars().all())


from sqlalchemy import Integer
