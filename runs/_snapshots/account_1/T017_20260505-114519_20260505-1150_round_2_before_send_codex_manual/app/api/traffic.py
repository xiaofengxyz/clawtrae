from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.exceptions import (
    OfflineEnvironmentException,
    DataSourceUnavailableException,
    InvalidParameterException,
    ResourceNotFoundException,
)
from app.schemas.base import BaseResponse, PaginatedResponse
from app.schemas.traffic import (
    TrafficConditionCreate,
    TrafficConditionUpdate,
    TrafficConditionResponse,
    TrafficQuery,
)
from app.services.traffic_service import TrafficConditionService, get_traffic_service


router = APIRouter(prefix="/traffic", tags=["实时地图路况"])


@router.get("/real-time", response_model=BaseResponse[Any])
async def get_real_time_traffic(
    location: Optional[str] = Query(None, description="位置/路段名称"),
    latitude: Optional[float] = Query(None, description="纬度"),
    longitude: Optional[float] = Query(None, description="经度"),
    db: Session = Depends(get_db)
):
    service = get_traffic_service(db)
    
    try:
        result = service.get_real_time_data(
            location=location,
            latitude=latitude,
            longitude=longitude
        )
        return BaseResponse(
            code=200,
            message="获取实时路况成功",
            data=result
        )
    except OfflineEnvironmentException as e:
        raise e
    except DataSourceUnavailableException as e:
        raise e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取实时路况失败: {str(e)}"
        )


@router.post("/", response_model=BaseResponse[TrafficConditionResponse])
async def create_traffic_condition(
    traffic_in: TrafficConditionCreate,
    db: Session = Depends(get_db)
):
    service = get_traffic_service(db)
    db_traffic = service.create(traffic_in)
    
    return BaseResponse(
        code=201,
        message="创建路况记录成功",
        data=TrafficConditionResponse.model_validate(db_traffic)
    )


@router.get("/{traffic_id}", response_model=BaseResponse[TrafficConditionResponse])
async def get_traffic_condition(
    traffic_id: int,
    db: Session = Depends(get_db)
):
    service = get_traffic_service(db)
    db_traffic = service.get_by_id(traffic_id)
    
    if not db_traffic:
        raise ResourceNotFoundException(resource_type="路况记录", resource_id=traffic_id)
    
    return BaseResponse(
        code=200,
        message="获取路况记录成功",
        data=TrafficConditionResponse.model_validate(db_traffic)
    )


@router.get("/", response_model=BaseResponse[PaginatedResponse[TrafficConditionResponse]])
async def list_traffic_conditions(
    location: Optional[str] = Query(None, description="位置关键词"),
    status_filter: Optional[str] = Query(None, alias="status", description="路况状态"),
    min_congestion: Optional[int] = Query(None, ge=0, le=4, description="最小拥堵等级"),
    max_congestion: Optional[int] = Query(None, ge=0, le=4, description="最大拥堵等级"),
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(10, ge=1, le=100, description="每页数量"),
    db: Session = Depends(get_db)
):
    service = get_traffic_service(db)
    
    query_params = TrafficQuery(
        location=location,
        status=status_filter,
        min_congestion_level=min_congestion,
        max_congestion_level=max_congestion,
    )
    
    skip = (page - 1) * page_size
    items = service.query(query_params, skip=skip, limit=page_size)
    total = service.count()
    
    response_items = [TrafficConditionResponse.model_validate(item) for item in items]
    
    paginated = PaginatedResponse(
        items=response_items,
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
        has_prev=page > 1,
    )
    
    return BaseResponse(
        code=200,
        message="获取路况列表成功",
        data=paginated
    )


@router.put("/{traffic_id}", response_model=BaseResponse[TrafficConditionResponse])
async def update_traffic_condition(
    traffic_id: int,
    traffic_in: TrafficConditionUpdate,
    db: Session = Depends(get_db)
):
    service = get_traffic_service(db)
    db_traffic = service.update(traffic_id, traffic_in)
    
    if not db_traffic:
        raise ResourceNotFoundException(resource_type="路况记录", resource_id=traffic_id)
    
    return BaseResponse(
        code=200,
        message="更新路况记录成功",
        data=TrafficConditionResponse.model_validate(db_traffic)
    )


@router.delete("/{traffic_id}", response_model=BaseResponse[Dict[str, bool]])
async def delete_traffic_condition(
    traffic_id: int,
    db: Session = Depends(get_db)
):
    service = get_traffic_service(db)
    success = service.delete(traffic_id)
    
    if not success:
        raise ResourceNotFoundException(resource_type="路况记录", resource_id=traffic_id)
    
    return BaseResponse(
        code=200,
        message="删除路况记录成功",
        data={"deleted": True}
    )
