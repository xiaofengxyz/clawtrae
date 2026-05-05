from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_db
from app.schemas import (
    PaginatedResponse,
    PaginationParams,
    RuleCreate,
    RuleResponse,
    RuleUpdate,
)
from app.services import RuleService

router = APIRouter(prefix="/rules", tags=["规则管理"])


@router.post(
    "",
    response_model=RuleResponse,
    status_code=status.HTTP_201_CREATED,
    summary="创建规则",
    description="创建一个新的风控规则",
)
async def create_rule(
    data: RuleCreate,
    db: AsyncSession = Depends(get_async_db),
) -> RuleResponse:
    service = RuleService(db)
    rule = await service.create(data)
    return RuleResponse.model_validate(rule)


@router.get(
    "",
    response_model=PaginatedResponse,
    summary="获取规则列表",
    description="分页获取规则列表，支持按分类和状态筛选",
)
async def list_rules(
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(20, ge=1, le=100, description="每页数量"),
    category: Optional[str] = Query(None, description="规则分类"),
    status: Optional[str] = Query(None, description="规则状态"),
    db: AsyncSession = Depends(get_async_db),
) -> PaginatedResponse:
    service = RuleService(db)
    rules, total = await service.get_list(
        page=page,
        page_size=page_size,
        category=category,
        status=status,
    )

    items = [RuleResponse.model_validate(rule) for rule in rules]
    total_pages = (total + page_size - 1) // page_size

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get(
    "/{rule_id}",
    response_model=RuleResponse,
    summary="获取规则详情",
    description="根据ID获取规则的详细信息",
)
async def get_rule(
    rule_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> RuleResponse:
    service = RuleService(db)
    rule = await service.get_by_id(rule_id, with_versions=True)
    return RuleResponse.model_validate(rule)


@router.put(
    "/{rule_id}",
    response_model=RuleResponse,
    summary="更新规则",
    description="更新规则的基本信息",
)
async def update_rule(
    rule_id: str,
    data: RuleUpdate,
    db: AsyncSession = Depends(get_async_db),
) -> RuleResponse:
    service = RuleService(db)
    rule = await service.update(rule_id, data)
    return RuleResponse.model_validate(rule)


@router.delete(
    "/{rule_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="删除规则",
    description="删除指定的规则及其所有版本和相关数据",
)
async def delete_rule(
    rule_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> None:
    service = RuleService(db)
    await service.delete(rule_id)
