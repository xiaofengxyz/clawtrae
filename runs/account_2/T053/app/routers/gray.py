from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_db
from app.schemas import (
    GrayStrategyCreate,
    GrayStrategyResponse,
    GrayStrategyUpdate,
    PaginatedResponse,
)
from app.services import GrayStrategyService

router = APIRouter(prefix="/gray-strategies", tags=["灰度策略管理"])


@router.post(
    "",
    response_model=GrayStrategyResponse,
    status_code=status.HTTP_201_CREATED,
    summary="创建灰度策略",
    description="为指定规则创建一个新的灰度发布策略",
)
async def create_gray_strategy(
    data: GrayStrategyCreate,
    db: AsyncSession = Depends(get_async_db),
) -> GrayStrategyResponse:
    service = GrayStrategyService(db)
    strategy = await service.create(data)
    return GrayStrategyResponse.model_validate(strategy)


@router.get(
    "",
    response_model=PaginatedResponse,
    summary="获取灰度策略列表",
    description="分页获取灰度策略列表，支持按规则ID和状态筛选",
)
async def list_gray_strategies(
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(20, ge=1, le=100, description="每页数量"),
    rule_id: Optional[str] = Query(None, description="规则ID"),
    status: Optional[str] = Query(None, description="策略状态"),
    db: AsyncSession = Depends(get_async_db),
) -> PaginatedResponse:
    service = GrayStrategyService(db)
    strategies, total = await service.get_list(
        page=page,
        page_size=page_size,
        rule_id=rule_id,
        status=status,
    )

    items = [GrayStrategyResponse.model_validate(s) for s in strategies]
    total_pages = (total + page_size - 1) // page_size

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get(
    "/{strategy_id}",
    response_model=GrayStrategyResponse,
    summary="获取灰度策略详情",
    description="根据ID获取灰度策略的详细信息",
)
async def get_gray_strategy(
    strategy_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> GrayStrategyResponse:
    service = GrayStrategyService(db)
    strategy = await service.get_by_id(strategy_id)
    return GrayStrategyResponse.model_validate(strategy)


@router.get(
    "/rule/{rule_id}/active",
    response_model=GrayStrategyResponse,
    summary="获取规则的活跃灰度策略",
    description="获取指定规则当前活跃的灰度策略",
)
async def get_active_gray_strategy(
    rule_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> GrayStrategyResponse:
    service = GrayStrategyService(db)
    strategy = await service.get_by_rule_id(rule_id)

    if not strategy:
        from app.exceptions import GrayStrategyNotFoundException

        raise GrayStrategyNotFoundException(
            message=f"规则 {rule_id} 没有活跃的灰度策略",
            details={"rule_id": rule_id},
        )

    return GrayStrategyResponse.model_validate(strategy)


@router.put(
    "/{strategy_id}",
    response_model=GrayStrategyResponse,
    summary="更新灰度策略",
    description="更新灰度策略的配置",
)
async def update_gray_strategy(
    strategy_id: str,
    data: GrayStrategyUpdate,
    db: AsyncSession = Depends(get_async_db),
) -> GrayStrategyResponse:
    service = GrayStrategyService(db)
    strategy = await service.update(strategy_id, data)
    return GrayStrategyResponse.model_validate(strategy)


@router.post(
    "/{strategy_id}/pause",
    response_model=GrayStrategyResponse,
    summary="暂停灰度策略",
    description="暂停活跃的灰度策略",
)
async def pause_gray_strategy(
    strategy_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> GrayStrategyResponse:
    service = GrayStrategyService(db)
    strategy = await service.pause(strategy_id)
    return GrayStrategyResponse.model_validate(strategy)


@router.post(
    "/{strategy_id}/resume",
    response_model=GrayStrategyResponse,
    summary="恢复灰度策略",
    description="恢复已暂停的灰度策略",
)
async def resume_gray_strategy(
    strategy_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> GrayStrategyResponse:
    service = GrayStrategyService(db)
    strategy = await service.resume(strategy_id)
    return GrayStrategyResponse.model_validate(strategy)


@router.post(
    "/{strategy_id}/end",
    response_model=GrayStrategyResponse,
    summary="结束灰度策略",
    description="结束灰度策略，所有流量将使用稳定版本",
)
async def end_gray_strategy(
    strategy_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> GrayStrategyResponse:
    service = GrayStrategyService(db)
    strategy = await service.end(strategy_id)
    return GrayStrategyResponse.model_validate(strategy)
