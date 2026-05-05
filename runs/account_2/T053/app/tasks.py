import asyncio
from typing import Any, Optional

from celery import shared_task

from app.celery_app import celery_app
from app.database import AsyncSessionLocal
from app.schemas import RuleEvaluateRequest
from app.services import HitAuditService, RuleEvaluatorService


@shared_task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=3,
    retry_kwargs={"max_retries": 3},
)
def evaluate_rule_task(
    self,
    rule_id: str,
    request_data: dict[str, Any],
    request_id: Optional[str] = None,
    user_id: Optional[str] = None,
    user_tags: Optional[list[str]] = None,
    region_code: Optional[str] = None,
) -> dict[str, Any]:
    async def _evaluate() -> dict[str, Any]:
        async with AsyncSessionLocal() as db:
            evaluator = RuleEvaluatorService(db)
            request = RuleEvaluateRequest(
                rule_id=rule_id,
                request_data=request_data,
                request_id=request_id,
                user_id=user_id,
                user_tags=user_tags,
                region_code=region_code,
            )
            result = await evaluator.evaluate(request)
            return result.model_dump()

    return asyncio.run(_evaluate())


@shared_task
def cleanup_expired_gray_strategies() -> int:
    from datetime import datetime, timezone

    from sqlalchemy import select

    from app.models import GrayStrategy

    async def _cleanup() -> int:
        async with AsyncSessionLocal() as db:
            query = (
                select(GrayStrategy)
                .where(
                    GrayStrategy.status == "active",
                    GrayStrategy.ended_at.isnot(None),
                    GrayStrategy.ended_at <= datetime.now(timezone.utc),
                )
            )
            result = await db.execute(query)
            strategies = list(result.scalars().all())

            for strategy in strategies:
                strategy.status = "ended"

            await db.commit()
            return len(strategies)

    return asyncio.run(_cleanup())


@shared_task
def archive_old_versions(days: int = 90) -> int:
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import select

    from app.models import RuleVersion

    async def _archive() -> int:
        cutoff_date = datetime.now(timezone.utc) - timedelta(days=days)

        async with AsyncSessionLocal() as db:
            query = (
                select(RuleVersion)
                .where(
                    RuleVersion.status.in_(["published", "rolled_back"]),
                    RuleVersion.is_current.is_(False),
                    RuleVersion.updated_at <= cutoff_date,
                )
            )
            result = await db.execute(query)
            versions = list(result.scalars().all())

            for version in versions:
                version.status = "archived"

            await db.commit()
            return len(versions)

    return asyncio.run(_archive())


@shared_task
def cleanup_old_audits(days: int = 365) -> int:
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import delete, select

    from app.models import HitAudit

    async def _cleanup() -> int:
        cutoff_date = datetime.now(timezone.utc) - timedelta(days=days)

        async with AsyncSessionLocal() as db:
            count_query = select(HitAudit.id).where(HitAudit.created_at <= cutoff_date)
            count_result = await db.execute(count_query)
            count = len(count_result.all())

            delete_query = delete(HitAudit).where(HitAudit.created_at <= cutoff_date)
            await db.execute(delete_query)
            await db.commit()

            return count

    return asyncio.run(_cleanup())
