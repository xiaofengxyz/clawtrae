from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_db
from app.schemas import (
    HitAuditQuery,
    HitAuditResponse,
    PaginatedResponse,
    PaginationParams,
    RuleEvaluateRequest,
    RuleEvaluateResponse,
)
from app.services import HitAuditService, RuleEvaluatorService

router = APIRouter(tags=["命中审计"])


@router.post(
    "/evaluate",
    response_model=RuleEvaluateResponse,
    summary="评估规则",
    description="评估指定规则是否命中，会根据灰度策略自动路由到对应版本",
)
async def evaluate_rule(
    request: RuleEvaluateRequest,
    db: AsyncSession = Depends(get_async_db),
) -> RuleEvaluateResponse:
    service = RuleEvaluatorService(db)
    return await service.evaluate(request)


@router.get(
    "/hit-audits",
    response_model=PaginatedResponse,
    summary="获取命中审计列表",
    description="分页获取命中审计记录，支持多种筛选条件",
)
async def list_hit_audits(
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(20, ge=1, le=100, description="每页数量"),
    rule_id: Optional[str] = Query(None, description="规则ID"),
    rule_version_id: Optional[str] = Query(None, description="规则版本ID"),
    request_id: Optional[str] = Query(None, description="请求ID"),
    user_id: Optional[str] = Query(None, description="用户ID"),
    is_hit: Optional[bool] = Query(None, description="是否命中"),
    is_gray_traffic: Optional[bool] = Query(None, description="是否灰度流量"),
    start_time: Optional[datetime] = Query(None, description="开始时间"),
    end_time: Optional[datetime] = Query(None, description="结束时间"),
    db: AsyncSession = Depends(get_async_db),
) -> PaginatedResponse:
    service = HitAuditService(db)

    query_params = HitAuditQuery(
        rule_id=rule_id,
        rule_version_id=rule_version_id,
        request_id=request_id,
        user_id=user_id,
        is_hit=is_hit,
        is_gray_traffic=is_gray_traffic,
        start_time=start_time,
        end_time=end_time,
    )

    pagination = PaginationParams(page=page, page_size=page_size)

    audits, total = await service.get_list(query_params, pagination)

    items = []
    for audit in audits:
        audit_dict = {
            "id": audit.id,
            "rule_version_id": audit.rule_version_id,
            "rule_id": None,
            "rule_name": None,
            "version": None,
            "request_id": audit.request_id,
            "user_id": audit.user_id,
            "user_tags": audit.user_tags,
            "region_code": audit.region_code,
            "request_data": audit.request_data,
            "hit_result": audit.hit_result,
            "is_hit": audit.is_hit,
            "hit_score": audit.hit_score,
            "execution_time_ms": audit.execution_time_ms,
            "error_message": audit.error_message,
            "is_gray_traffic": audit.is_gray_traffic,
            "created_at": audit.created_at,
        }

        if hasattr(audit, "rule_version") and audit.rule_version:
            audit_dict["version"] = audit.rule_version.version
            if hasattr(audit.rule_version, "rule") and audit.rule_version.rule:
                audit_dict["rule_id"] = audit.rule_version.rule.id
                audit_dict["rule_name"] = audit.rule_version.rule.name

        items.append(HitAuditResponse.model_validate(audit_dict))

    total_pages = (total + page_size - 1) // page_size

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get(
    "/hit-audits/{audit_id}",
    response_model=HitAuditResponse,
    summary="获取命中审计详情",
    description="根据ID获取命中审计的详细信息",
)
async def get_hit_audit(
    audit_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> HitAuditResponse:
    service = HitAuditService(db)
    audit = await service.get_by_id(audit_id)

    audit_dict = {
        "id": audit.id,
        "rule_version_id": audit.rule_version_id,
        "rule_id": None,
        "rule_name": None,
        "version": None,
        "request_id": audit.request_id,
        "user_id": audit.user_id,
        "user_tags": audit.user_tags,
        "region_code": audit.region_code,
        "request_data": audit.request_data,
        "hit_result": audit.hit_result,
        "is_hit": audit.is_hit,
        "hit_score": audit.hit_score,
        "execution_time_ms": audit.execution_time_ms,
        "error_message": audit.error_message,
        "is_gray_traffic": audit.is_gray_traffic,
        "created_at": audit.created_at,
    }

    if hasattr(audit, "rule_version") and audit.rule_version:
        audit_dict["version"] = audit.rule_version.version
        if hasattr(audit.rule_version, "rule") and audit.rule_version.rule:
            audit_dict["rule_id"] = audit.rule_version.rule.id
            audit_dict["rule_name"] = audit.rule_version.rule.name

    return HitAuditResponse.model_validate(audit_dict)


@router.get(
    "/hit-audits/request/{request_id}",
    response_model=list[HitAuditResponse],
    summary="按请求ID获取审计记录",
    description="根据请求ID获取所有相关的命中审计记录",
)
async def get_hit_audits_by_request_id(
    request_id: str,
    db: AsyncSession = Depends(get_async_db),
) -> list[HitAuditResponse]:
    service = HitAuditService(db)
    audits = await service.get_by_request_id(request_id)

    items = []
    for audit in audits:
        audit_dict = {
            "id": audit.id,
            "rule_version_id": audit.rule_version_id,
            "rule_id": None,
            "rule_name": None,
            "version": None,
            "request_id": audit.request_id,
            "user_id": audit.user_id,
            "user_tags": audit.user_tags,
            "region_code": audit.region_code,
            "request_data": audit.request_data,
            "hit_result": audit.hit_result,
            "is_hit": audit.is_hit,
            "hit_score": audit.hit_score,
            "execution_time_ms": audit.execution_time_ms,
            "error_message": audit.error_message,
            "is_gray_traffic": audit.is_gray_traffic,
            "created_at": audit.created_at,
        }

        if hasattr(audit, "rule_version") and audit.rule_version:
            audit_dict["version"] = audit.rule_version.version
            if hasattr(audit.rule_version, "rule") and audit.rule_version.rule:
                audit_dict["rule_id"] = audit.rule_version.rule.id
                audit_dict["rule_name"] = audit.rule_version.rule.name

        items.append(HitAuditResponse.model_validate(audit_dict))

    return items


@router.get(
    "/statistics",
    summary="获取审计统计",
    description="获取命中审计的统计信息",
)
async def get_audit_statistics(
    rule_id: Optional[str] = Query(None, description="规则ID"),
    rule_version_id: Optional[str] = Query(None, description="规则版本ID"),
    start_time: Optional[datetime] = Query(None, description="开始时间"),
    end_time: Optional[datetime] = Query(None, description="结束时间"),
    db: AsyncSession = Depends(get_async_db),
) -> dict[str, object]:
    service = HitAuditService(db)
    return await service.get_statistics(
        rule_id=rule_id,
        rule_version_id=rule_version_id,
        start_time=start_time,
        end_time=end_time,
    )
