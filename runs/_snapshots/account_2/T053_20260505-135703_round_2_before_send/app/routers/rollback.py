from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_db
from app.schemas import (
    PaginatedResponse,
    RollbackRequest,
    RollbackResponse,
    RuleVersionResponse,
)
from app.services import RollbackService

router = APIRouter(prefix="/rollback", tags=["版本回滚"])


@router.post(
    "",
    response_model=RollbackResponse,
    status_code=status.HTTP_200_OK,
    summary="执行回滚",
    description="将规则回滚到指定的历史版本",
)
async def execute_rollback(
    request: RollbackRequest,
    db: AsyncSession = Depends(get_async_db),
) -> RollbackResponse:
    service = RollbackService(db)
    return await service.execute(request)


@router.get(
    "/history/{rule_id}",
    response_model=PaginatedResponse,
    summary="获取回滚历史",
    description="获取指定规则的回滚历史记录",
)
async def get_rollback_history(
    rule_id: str,
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(20, ge=1, le=100, description="每页数量"),
    db: AsyncSession = Depends(get_async_db),
) -> PaginatedResponse:
    service = RollbackService(db)
    versions, total = await service.get_rollback_history(
        rule_id=rule_id,
        page=page,
        page_size=page_size,
    )

    items = [RuleVersionResponse.model_validate(v) for v in versions]
    total_pages = (total + page_size - 1) // page_size

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get(
    "/check",
    summary="检查回滚可行性",
    description="检查是否可以将规则回滚到指定版本",
)
async def check_rollback_feasibility(
    rule_id: str,
    version_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> dict[str, object]:
    service = RollbackService(db)
    return await service.can_rollback_to(rule_id, version_id)
