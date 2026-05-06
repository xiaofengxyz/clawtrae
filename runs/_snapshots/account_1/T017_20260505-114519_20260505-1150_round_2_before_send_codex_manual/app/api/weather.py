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
from app.schemas.weather import (
    WeatherAlertCreate,
    WeatherAlertUpdate,
    WeatherAlertResponse,
    WeatherAlertQuery,
    WeatherConditionCreate,
    WeatherConditionUpdate,
    WeatherConditionResponse,
    WeatherConditionQuery,
)
from app.services.weather_service import (
    WeatherAlertService,
    WeatherConditionService,
    get_weather_alert_service,
    get_weather_condition_service,
)


router = APIRouter(prefix="/weather", tags=["实时天气"])


@router.get("/alert/real-time", response_model=BaseResponse[Any])
async def get_real_time_weather_alert(
    location: Optional[str] = Query(None, description="区域"),
    alert_type: Optional[str] = Query(None, description="预警类型"),
    is_active: bool = Query(True, description="是否仅生效"),
    db: Session = Depends(get_db)
):
    service = get_weather_alert_service(db)
    
    try:
        result = service.get_real_time_data(
            location=location,
            alert_type=alert_type,
            is_active=is_active
        )
        return BaseResponse(
            code=200,
            message="获取实时天气预警成功",
            data=result
        )
    except OfflineEnvironmentException as e:
        raise e
    except DataSourceUnavailableException as e:
        raise e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取实时天气预警失败: {str(e)}"
        )


@router.get("/condition/real-time", response_model=BaseResponse[Any])
async def get_real_time_weather_condition(
    location: Optional[str] = Query(None, description="地点"),
    latitude: Optional[float] = Query(None, description="纬度"),
    longitude: Optional[float] = Query(None, description="经度"),
    db: Session = Depends(get_db)
):
    service = get_weather_condition_service(db)
    
    try:
        result = service.get_real_time_data(
            location=location,
            latitude=latitude,
            longitude=longitude
        )
        return BaseResponse(
            code=200,
            message="获取实时天气状况成功",
            data=result
        )
    except OfflineEnvironmentException as e:
        raise e
    except DataSourceUnavailableException as e:
        raise e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"获取实时天气状况失败: {str(e)}"
        )


@router.post("/alert", response_model=BaseResponse[WeatherAlertResponse])
async def create_weather_alert(
    alert_in: WeatherAlertCreate,
    db: Session = Depends(get_db)
):
    service = get_weather_alert_service(db)
    db_alert = service.create(alert_in)
    
    return BaseResponse(
        code=201,
        message="创建天气预警记录成功",
        data=WeatherAlertResponse.model_validate(db_alert)
    )


@router.get("/alert/{alert_id}", response_model=BaseResponse[WeatherAlertResponse])
async def get_weather_alert(
    alert_id: int,
    db: Session = Depends(get_db)
):
    service = get_weather_alert_service(db)
    db_alert = service.get_by_id(alert_id)
    
    if not db_alert:
        raise ResourceNotFoundException(resource_type="天气预警记录", resource_id=alert_id)
    
    return BaseResponse(
        code=200,
        message="获取天气预警记录成功",
        data=WeatherAlertResponse.model_validate(db_alert)
    )


@router.get("/alert", response_model=BaseResponse[PaginatedResponse[WeatherAlertResponse]])
async def list_weather_alerts(
    alert_type: Optional[str] = Query(None, description="预警类型"),
    alert_level: Optional[str] = Query(None, description="预警级别"),
    location: Optional[str] = Query(None, description="区域关键词"),
    is_active: Optional[str] = Query(None, description="是否生效: 是/否"),
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(10, ge=1, le=100, description="每页数量"),
    db: Session = Depends(get_db)
):
    service = get_weather_alert_service(db)
    
    query_params = WeatherAlertQuery(
        alert_type=alert_type,
        alert_level=alert_level,
        location=location,
        is_active=is_active,
    )
    
    skip = (page - 1) * page_size
    items = service.query(query_params, skip=skip, limit=page_size)
    total = service.count()
    
    response_items = [WeatherAlertResponse.model_validate(item) for item in items]
    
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
        message="获取天气预警列表成功",
        data=paginated
    )


@router.get("/alert/active", response_model=BaseResponse[List[WeatherAlertResponse]])
async def get_active_alerts(
    location: Optional[str] = Query(None, description="区域关键词"),
    db: Session = Depends(get_db)
):
    service = get_weather_alert_service(db)
    items = service.get_active_alerts(location)
    
    response_items = [WeatherAlertResponse.model_validate(item) for item in items]
    
    return BaseResponse(
        code=200,
        message="获取生效预警成功",
        data=response_items
    )


@router.put("/alert/{alert_id}", response_model=BaseResponse[WeatherAlertResponse])
async def update_weather_alert(
    alert_id: int,
    alert_in: WeatherAlertUpdate,
    db: Session = Depends(get_db)
):
    service = get_weather_alert_service(db)
    db_alert = service.update(alert_id, alert_in)
    
    if not db_alert:
        raise ResourceNotFoundException(resource_type="天气预警记录", resource_id=alert_id)
    
    return BaseResponse(
        code=200,
        message="更新天气预警记录成功",
        data=WeatherAlertResponse.model_validate(db_alert)
    )


@router.delete("/alert/{alert_id}", response_model=BaseResponse[Dict[str, bool]])
async def delete_weather_alert(
    alert_id: int,
    db: Session = Depends(get_db)
):
    service = get_weather_alert_service(db)
    success = service.delete(alert_id)
    
    if not success:
        raise ResourceNotFoundException(resource_type="天气预警记录", resource_id=alert_id)
    
    return BaseResponse(
        code=200,
        message="删除天气预警记录成功",
        data={"deleted": True}
    )


@router.post("/condition", response_model=BaseResponse[WeatherConditionResponse])
async def create_weather_condition(
    condition_in: WeatherConditionCreate,
    db: Session = Depends(get_db)
):
    service = get_weather_condition_service(db)
    db_condition = service.create(condition_in)
    
    return BaseResponse(
        code=201,
        message="创建天气状况记录成功",
        data=WeatherConditionResponse.model_validate(db_condition)
    )


@router.get("/condition/{condition_id}", response_model=BaseResponse[WeatherConditionResponse])
async def get_weather_condition(
    condition_id: int,
    db: Session = Depends(get_db)
):
    service = get_weather_condition_service(db)
    db_condition = service.get_by_id(condition_id)
    
    if not db_condition:
        raise ResourceNotFoundException(resource_type="天气状况记录", resource_id=condition_id)
    
    return BaseResponse(
        code=200,
        message="获取天气状况记录成功",
        data=WeatherConditionResponse.model_validate(db_condition)
    )


@router.get("/condition", response_model=BaseResponse[PaginatedResponse[WeatherConditionResponse]])
async def list_weather_conditions(
    location: Optional[str] = Query(None, description="地点关键词"),
    weather: Optional[str] = Query(None, description="天气状况"),
    min_temp: Optional[float] = Query(None, description="最低温度"),
    max_temp: Optional[float] = Query(None, description="最高温度"),
    page: int = Query(1, ge=1, description="页码"),
    page_size: int = Query(10, ge=1, le=100, description="每页数量"),
    db: Session = Depends(get_db)
):
    service = get_weather_condition_service(db)
    
    query_params = WeatherConditionQuery(
        location=location,
        weather=weather,
        min_temperature=min_temp,
        max_temperature=max_temp,
    )
    
    skip = (page - 1) * page_size
    items = service.query(query_params, skip=skip, limit=page_size)
    total = service.count()
    
    response_items = [WeatherConditionResponse.model_validate(item) for item in items]
    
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
        message="获取天气状况列表成功",
        data=paginated
    )


@router.get("/condition/latest/{location}", response_model=BaseResponse[WeatherConditionResponse])
async def get_latest_condition(
    location: str,
    db: Session = Depends(get_db)
):
    service = get_weather_condition_service(db)
    db_condition = service.get_latest_by_location(location)
    
    if not db_condition:
        raise ResourceNotFoundException(resource_type=f"地点 {location} 的天气状况记录")
    
    return BaseResponse(
        code=200,
        message="获取最新天气状况成功",
        data=WeatherConditionResponse.model_validate(db_condition)
    )


@router.put("/condition/{condition_id}", response_model=BaseResponse[WeatherConditionResponse])
async def update_weather_condition(
    condition_id: int,
    condition_in: WeatherConditionUpdate,
    db: Session = Depends(get_db)
):
    service = get_weather_condition_service(db)
    db_condition = service.update(condition_id, condition_in)
    
    if not db_condition:
        raise ResourceNotFoundException(resource_type="天气状况记录", resource_id=condition_id)
    
    return BaseResponse(
        code=200,
        message="更新天气状况记录成功",
        data=WeatherConditionResponse.model_validate(db_condition)
    )


@router.delete("/condition/{condition_id}", response_model=BaseResponse[Dict[str, bool]])
async def delete_weather_condition(
    condition_id: int,
    db: Session = Depends(get_db)
):
    service = get_weather_condition_service(db)
    success = service.delete(condition_id)
    
    if not success:
        raise ResourceNotFoundException(resource_type="天气状况记录", resource_id=condition_id)
    
    return BaseResponse(
        code=200,
        message="删除天气状况记录成功",
        data={"deleted": True}
    )
