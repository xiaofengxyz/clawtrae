from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_db
from app.schemas import (
    PaginatedResponse,
    RuleVersionCreate,
    RuleVersionPublish,
    RuleVersionResponse,
    RuleVersionUpdate,
)
from app.services import RuleVersionService

router = APIRouter(prefix="/rule-versions", tags=["规则版本管理"])


@router.post(
    "",
    response_model=RuleVersionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="创建规则版本",
    description="为指定规则创建一个新的版本",
)
async def create_version(
    data: RuleVersionCreate,
    db: AsyncSession = Depends(get_async_db),
) -> RuleVersionResponse:
    service = RuleVersionService(db)
    version = await service.create(data)
    return RuleVersionResponse.model_validate(version)


@router.get(
    "/{version_id}",
    response_model=RuleVersionResponse,
    summary="获取版本详情",
    description="根据ID获取规则版本的详细信息",
)
async def get_version(
    version_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> RuleVersionResponse:
    service = RuleVersionService(db)
    version = await service.get_by_id(version_id)
    return RuleVersionResponse.model_validate(version)


@router.get(
    "/rule/{rule_id}",
    response_model=PaginatedResponse,
    summary="获取规则的版本列表",
    description="分页获取指定规则的所有版本",
)
async def list_versions(
    rule_id: str,
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(20, ge=1, le=100, description="每页数量"),
    status: Optional[str] = Query(None, description="版本状态"),
    db: AsyncSession = Depends(get_async_db),
) -> PaginatedResponse:
    service = RuleVersionService(db)
    versions, total = await service.get_list(
        rule_id=rule_id,
        page=page,
        page_size=page_size,
        status=status,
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
    "/rule/{rule_id}/current",
    response_model=RuleVersionResponse,
    summary="获取当前版本",
    description="获取指定规则的当前激活版本",
)
async def get_current_version(
    rule_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> RuleVersionResponse:
    service = RuleVersionService(db)
    version = await service.get_current_version(rule_id)

    if not version:
        from app.exceptions import RuleVersionNotFoundException

        raise RuleVersionNotFoundException(
            message=f"规则 {rule_id} 没有激活的版本",
            details={"rule_id": rule_id},
        )

    return RuleVersionResponse.model_validate(version)


@router.put(
    "/{version_id}",
    response_model=RuleVersionResponse,
    summary="更新版本",
    description="更新规则版本的内容（仅草稿状态可更新）",
)
async def update_version(
    version_id: str,
    data: RuleVersionUpdate,
    db: AsyncSession = Depends(get_async_db),
) -> RuleVersionResponse:
    service = RuleVersionService(db)
    version = await service.update(version_id, data)
    return RuleVersionResponse.model_validate(version)


@router.post(
    "/{version_id}/publish",
    response_model=RuleVersionResponse,
    summary="发布版本",
    description="发布规则版本，使其成为当前激活版本",
)
async def publish_version(
    version_id: str,
    data: RuleVersionPublish,
    db: AsyncSession = Depends(get_async_db),
) -> RuleVersionResponse:
    service = RuleVersionService(db)
    version = await service.publish(version_id, data.published_by)
    return RuleVersionResponse.model_validate(version)
