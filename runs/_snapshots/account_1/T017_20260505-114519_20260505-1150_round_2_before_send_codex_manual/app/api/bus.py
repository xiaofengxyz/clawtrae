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
from app.schemas.bus import (
    BusArrivalCreate,
    BusArrivalUpdate,
    BusArrivalResponse,
    BusQuery,
)
from app.services.bus_service import BusArrivalService, get_bus_service


router = APIRouter(prefix="/bus", tags=["实时公交到站"])


@router.get("/real-time", response_model=BaseResponse[Any])
async def get_real_time_bus(
    line_name: Optional[str] = Query(None, description="公交线路名称"),
    station_name: Optional[str] = Query(None, description="站点名称"),
    bus_id: Optional[str] = Query(None, description="车辆ID"),
    db: Session = Depends(get_db)
):
    service = get_bus_service(db)
    
    try:
        result = service.get_real_time_data(
            line_name=line_name,
            station_name=station_name,
            bus_id=bus_id
        )
        return BaseResponse(
            code=200,
            message="获取实时公交到站信息成功",
            data=result
        )
    except OfflineEnvironmentException as e:
        raise e
    except DataSourceUnavailableException as e:
        raise e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取实时公交到站信息失败: {str(e)}"
        )


@router.post("/", response_model=BaseResponse[BusArrivalResponse])
async def create_bus_arrival(
    bus_in: BusArrivalCreate,
    db: Session = Depends(get_db)
):
    service = get_bus_service(db)
    db_bus = service.create(bus_in)
    
    return BaseResponse(
        code=201,
        message="创建公交到站记录成功",
        data=BusArrivalResponse.model_validate(db_bus)
    )


@router.get("/{bus_id}", response_model=BaseResponse[BusArrivalResponse])
async def get_bus_arrival(
    bus_id: int,
    db: Session = Depends(get_db)
):
    service = get_bus_service(db)
    db_bus = service.get_by_id(bus_id)
    
    if not db_bus:
        raise ResourceNotFoundException(resource_type="公交到站记录", resource_id=bus_id)
    
    return BaseResponse(
        code=200,
        message="获取公交到站记录成功",
        data=BusArrivalResponse.model_validate(db_bus)
    )


@router.get("/", response_model=BaseResponse[PaginatedResponse[BusArrivalResponse]])
async def list_bus_arrivals(
    line_name: Optional[str] = Query(None, description="线路名称关键词"),
    line_number: Optional[str] = Query(None, description="线路编号"),
    station_name: Optional[str] = Query(None, description="站点名称关键词"),
    station_id: Optional[str] = Query(None, description="站点ID"),
    bus_id_filter: Optional[str] = Query(None, alias="bus_id", description="车辆ID"),
    is_delayed: Optional[str] = Query(None, description="是否延误: 是/否"),
    max_eta: Optional[int] = Query(None, gt=0, description="最大预计到达时间 (分钟)"),
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(10, ge=1, le=100, description="每页数量"),
    db: Session = Depends(get_db)
):
    service = get_bus_service(db)
    
    query_params = BusQuery(
        line_name=line_name,
        line_number=line_number,
        station_name=station_name,
        station_id=station_id,
        bus_id=bus_id_filter,
        is_delayed=is_delayed,
        max_eta_minutes=max_eta,
    )
    
    skip = (page - 1) * page_size
    items = service.query(query_params, skip=skip, limit=page_size)
    total = service.count()
    
    response_items = [BusArrivalResponse.model_validate(item) for item in items]
    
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
        message="获取公交到站列表成功",
        data=paginated
    )


@router.get("/line/{line_name}/station/{station_name}", response_model=BaseResponse[List[BusArrivalResponse]])
async def get_bus_by_line_and_station(
    line_name: str,
    station_name: str,
    db: Session = Depends(get_db)
):
    service = get_bus_service(db)
    items = service.get_by_line_and_station(line_name, station_name)
    
    response_items = [BusArrivalResponse.model_validate(item) for item in items]
    
    return BaseResponse(
        code=200,
        message=f"获取线路 {line_name} 在站点 {station_name} 的公交信息成功",
        data=response_items
    )


@router.put("/{bus_id}", response_model=BaseResponse[BusArrivalResponse])
async def update_bus_arrival(
    bus_id: int,
    bus_in: BusArrivalUpdate,
    db: Session = Depends(get_db)
):
    service = get_bus_service(db)
    db_bus = service.update(bus_id, bus_in)
    
    if not db_bus:
        raise ResourceNotFoundException(resource_type="公交到站记录", resource_id=bus_id)
    
    return BaseResponse(
        code=200,
        message="更新公交到站记录成功",
        data=BusArrivalResponse.model_validate(db_bus)
    )


@router.delete("/{bus_id}", response_model=BaseResponse[Dict[str, bool]])
async def delete_bus_arrival(
    bus_id: int,
    db: Session = Depends(get_db)
):
    service = get_bus_service(db)
    success = service.delete(bus_id)
    
    if not success:
        raise ResourceNotFoundException(resource_type="公交到站记录", resource_id=bus_id)
    
    return BaseResponse(
        code=200,
        message="删除公交到站记录成功",
        data={"deleted": True}
    )
