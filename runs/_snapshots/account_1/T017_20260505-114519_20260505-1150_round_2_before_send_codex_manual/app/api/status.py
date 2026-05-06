from typing import Any, Dict, List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import settings
from app.schemas.base import BaseResponse, ServiceAvailability
from app.services.traffic_service import TrafficConditionService, get_traffic_service
from app.services.bus_service import BusArrivalService, get_bus_service
from app.services.weather_service import (
    WeatherAlertService, WeatherConditionService,
    get_weather_alert_service, get_weather_condition_service
)


router = APIRouter(prefix="/status", tags=["服务状态"])


@router.get("/overview", response_model=BaseResponse[Dict[str, Any]])
async def get_overview_status():
    overview = {
        "service_name": settings.APP_NAME,
        "environment_status": {
            "is_offline": not settings.REAL_TIME_DATA_ENABLED,
            "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
            "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
        },
        "real_time_data_services": {
            "traffic": {
                "name": "实时地图路况",
                "enabled": False,
                "required_dependencies": [
                    "外部网络连接",
                    "地图数据API (如高德/百度/腾讯地图)",
                    "有效的API密钥",
                    "实时交通数据订阅权限"
                ]
            },
            "bus": {
                "name": "实时公交到站",
                "enabled": False,
                "required_dependencies": [
                    "外部网络连接",
                    "公交实时数据API (如城市公交系统API)",
                    "有效的API密钥",
                    "公交实时数据订阅权限"
                ]
            },
            "weather_alert": {
                "name": "实时天气预警",
                "enabled": False,
                "required_dependencies": [
                    "外部网络连接",
                    "气象数据API (如中国天气网/OpenWeatherMap)",
                    "有效的API密钥",
                    "天气预警数据订阅权限"
                ]
            },
            "weather_condition": {
                "name": "实时天气状况",
                "enabled": False,
                "required_dependencies": [
                    "外部网络连接",
                    "气象数据API",
                    "有效的API密钥",
                    "实时天气数据订阅权限"
                ]
            }
        },
        "limitations": {
            "description": "当前处于完全离线环境，无法获取实时数据",
            "requirements": [
                "1. 外部网络连接",
                "2. 第三方数据API (地图/公交/气象)",
                "3. 有效的API密钥和订阅权限",
                "4. 配置 REAL_TIME_DATA_ENABLED=True",
                "5. 配置 REAL_TIME_DATA_SOURCE=<API地址>"
            ]
        }
    }
    
    return BaseResponse(
        code=200,
        message="服务状态查询成功",
        data=overview
    )


@router.get("/traffic", response_model=BaseResponse[ServiceAvailability])
async def get_traffic_service_status(db: Session = Depends(get_db)):
    service = get_traffic_service(db)
    status = service.get_service_status()
    
    availability = ServiceAvailability(
        service_name=status.service_name,
        is_available=status.is_available,
        availability_reason=status.reason,
        required_dependencies=status.required_dependencies,
        configuration_status=status.configuration,
    )
    
    return BaseResponse(
        code=200,
        message="路况服务状态查询成功",
        data=availability
    )


@router.get("/bus", response_model=BaseResponse[ServiceAvailability])
async def get_bus_service_status(db: Session = Depends(get_db)):
    service = get_bus_service(db)
    status = service.get_service_status()
    
    availability = ServiceAvailability(
        service_name=status.service_name,
        is_available=status.is_available,
        availability_reason=status.reason,
        required_dependencies=status.required_dependencies,
        configuration_status=status.configuration,
    )
    
    return BaseResponse(
        code=200,
        message="公交服务状态查询成功",
        data=availability
    )


@router.get("/weather-alert", response_model=BaseResponse[ServiceAvailability])
async def get_weather_alert_service_status(db: Session = Depends(get_db)):
    service = get_weather_alert_service(db)
    status = service.get_service_status()
    
    availability = ServiceAvailability(
        service_name=status.service_name,
        is_available=status.is_available,
        availability_reason=status.reason,
        required_dependencies=status.required_dependencies,
        configuration_status=status.configuration,
    )
    
    return BaseResponse(
        code=200,
        message="天气预警服务状态查询成功",
        data=availability
    )


@router.get("/weather-condition", response_model=BaseResponse[ServiceAvailability])
async def get_weather_condition_service_status(db: Session = Depends(get_db)):
    service = get_weather_condition_service(db)
    status = service.get_service_status()
    
    availability = ServiceAvailability(
        service_name=status.service_name,
        is_available=status.is_available,
        availability_reason=status.reason,
        required_dependencies=status.required_dependencies,
        configuration_status=status.configuration,
    )
    
    return BaseResponse(
        code=200,
        message="天气状况服务状态查询成功",
        data=availability
    )


@router.get("/all", response_model=BaseResponse[List[ServiceAvailability]])
async def get_all_services_status(db: Session = Depends(get_db)):
    services = [
        get_traffic_service(db),
        get_bus_service(db),
        get_weather_alert_service(db),
        get_weather_condition_service(db),
    ]
    
    availabilities = []
    for service in services:
        status = service.get_service_status()
        availabilities.append(
            ServiceAvailability(
                service_name=status.service_name,
                is_available=status.is_available,
                availability_reason=status.reason,
                required_dependencies=status.required_dependencies,
                configuration_status=status.configuration,
            )
        )
    
    return BaseResponse(
        code=200,
        message="所有服务状态查询成功",
        data=availabilities
    )
