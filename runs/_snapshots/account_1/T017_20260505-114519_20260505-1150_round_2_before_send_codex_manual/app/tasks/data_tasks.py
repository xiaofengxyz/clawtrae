import logging
from datetime import datetime
from typing import Any, Dict, Optional

from celery.utils.log import get_task_logger

from app.core.config import settings
from app.core.exceptions import (
    OfflineEnvironmentException,
    DataSourceUnavailableException,
)
from app.db.database import SessionLocal
from app.services.traffic_service import TrafficConditionService
from app.services.bus_service import BusArrivalService
from app.services.weather_service import WeatherAlertService, WeatherConditionService
from app.tasks.celery_app import celery_app


logger = get_task_logger(__name__)


class TaskStatus:
    PENDING = "PENDING"
    STARTED = "STARTED"
    SUCCESS = "SUCCESS"
    FAILURE = "FAILURE"
    RETRY = "RETRY"


def check_offline_environment() -> Dict[str, Any]:
    status = {
        "is_offline": not settings.REAL_TIME_DATA_ENABLED,
        "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
        "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
        "reason": "",
    }
    
    if not settings.REAL_TIME_DATA_ENABLED:
        status["reason"] = "实时数据功能已禁用 (REAL_TIME_DATA_ENABLED=False)。"
        status["reason"] += "当前处于完全离线环境，无法获取实时数据。"
        status["reason"] += "需要: 1) 外部网络连接, 2) 第三方数据API, 3) 有效的API密钥"
    elif not settings.REAL_TIME_DATA_SOURCE:
        status["reason"] = "未配置数据源 (REAL_TIME_DATA_SOURCE=None)。"
        status["reason"] += "请配置有效的数据API地址。"
    
    return status


@celery_app.task(
    bind=True,
    name="tasks.fetch_traffic_data",
    max_retries=3,
    default_retry_delay=60,
)
def fetch_traffic_data(self, location: Optional[str] = None, 
                        latitude: Optional[float] = None,
                        longitude: Optional[float] = None,
                        **kwargs) -> Dict[str, Any]:
    task_start_time = datetime.utcnow()
    
    logger.info(f"Starting fetch_traffic_data task at {task_start_time}")
    logger.info(f"Parameters: location={location}, lat={latitude}, lon={longitude}")
    
    env_status = check_offline_environment()
    if env_status["is_offline"]:
        error_msg = env_status["reason"]
        logger.warning(f"fetch_traffic_data failed: {error_msg}")
        
        result = {
            "task_id": self.request.id,
            "status": TaskStatus.FAILURE,
            "task_name": "fetch_traffic_data",
            "data_type": "实时地图路况",
            "start_time": task_start_time.isoformat(),
            "end_time": datetime.utcnow().isoformat(),
            "is_offline": True,
            "error_code": "OFFLINE_ENVIRONMENT",
            "error_message": error_msg,
            "required_dependencies": [
                "外部网络连接",
                "地图数据API (如高德/百度/腾讯地图)",
                "有效的API密钥",
                "实时交通数据订阅权限"
            ],
            "configuration": {
                "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
                "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
            },
            "parameters": {
                "location": location,
                "latitude": latitude,
                "longitude": longitude,
            }
        }
        
        self.update_state(state=TaskStatus.FAILURE, meta=result)
        return result
    
    if not settings.REAL_TIME_DATA_SOURCE:
        error_msg = "未配置数据源地址 (REAL_TIME_DATA_SOURCE=None)"
        logger.warning(f"fetch_traffic_data failed: {error_msg}")
        
        result = {
            "task_id": self.request.id,
            "status": TaskStatus.FAILURE,
            "task_name": "fetch_traffic_data",
            "data_type": "实时地图路况",
            "start_time": task_start_time.isoformat(),
            "end_time": datetime.utcnow().isoformat(),
            "is_offline": True,
            "error_code": "DATA_SOURCE_MISSING",
            "error_message": error_msg,
            "required_dependencies": [
                "配置 REAL_TIME_DATA_SOURCE",
                "有效的数据源API地址"
            ],
            "configuration": {
                "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
                "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
            },
            "parameters": {
                "location": location,
                "latitude": latitude,
                "longitude": longitude,
            }
        }
        
        self.update_state(state=TaskStatus.FAILURE, meta=result)
        return result
    
    result = {
        "task_id": self.request.id,
        "status": TaskStatus.FAILURE,
        "task_name": "fetch_traffic_data",
        "data_type": "实时地图路况",
        "start_time": task_start_time.isoformat(),
        "end_time": datetime.utcnow().isoformat(),
        "is_offline": False,
        "error_code": "FETCH_FAILED",
        "error_message": "当前环境不支持实际数据获取。需要实现具体的API调用逻辑。",
        "note": "此任务框架已就绪，需要接入真实的地图API (如高德地图、百度地图等)",
        "required_dependencies": [
            "外部网络连接",
            f"数据源API: {settings.REAL_TIME_DATA_SOURCE}",
            "有效的API密钥"
        ],
    }
    
    self.update_state(state=TaskStatus.FAILURE, meta=result)
    return result


@celery_app.task(
    bind=True,
    name="tasks.fetch_bus_data",
    max_retries=3,
    default_retry_delay=60,
)
def fetch_bus_data(self, line_name: Optional[str] = None,
                    station_name: Optional[str] = None,
                    bus_id: Optional[str] = None,
                    **kwargs) -> Dict[str, Any]:
    task_start_time = datetime.utcnow()
    
    logger.info(f"Starting fetch_bus_data task at {task_start_time}")
    logger.info(f"Parameters: line={line_name}, station={station_name}, bus_id={bus_id}")
    
    env_status = check_offline_environment()
    if env_status["is_offline"]:
        error_msg = env_status["reason"]
        logger.warning(f"fetch_bus_data failed: {error_msg}")
        
        result = {
            "task_id": self.request.id,
            "status": TaskStatus.FAILURE,
            "task_name": "fetch_bus_data",
            "data_type": "实时公交到站",
            "start_time": task_start_time.isoformat(),
            "end_time": datetime.utcnow().isoformat(),
            "is_offline": True,
            "error_code": "OFFLINE_ENVIRONMENT",
            "error_message": error_msg,
            "required_dependencies": [
                "外部网络连接",
                "公交实时数据API (如城市公交系统API)",
                "有效的API密钥",
                "公交实时数据订阅权限"
            ],
            "configuration": {
                "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
                "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
            },
            "parameters": {
                "line_name": line_name,
                "station_name": station_name,
                "bus_id": bus_id,
            }
        }
        
        self.update_state(state=TaskStatus.FAILURE, meta=result)
        return result
    
    result = {
        "task_id": self.request.id,
        "status": TaskStatus.FAILURE,
        "task_name": "fetch_bus_data",
        "data_type": "实时公交到站",
        "start_time": task_start_time.isoformat(),
        "end_time": datetime.utcnow().isoformat(),
        "is_offline": False,
        "error_code": "FETCH_FAILED",
        "error_message": "当前环境不支持实际数据获取。需要实现具体的API调用逻辑。",
        "note": "此任务框架已就绪，需要接入真实的公交数据API",
        "required_dependencies": [
            "外部网络连接",
            f"数据源API: {settings.REAL_TIME_DATA_SOURCE}",
            "有效的API密钥"
        ],
    }
    
    self.update_state(state=TaskStatus.FAILURE, meta=result)
    return result


@celery_app.task(
    bind=True,
    name="tasks.fetch_weather_alert_data",
    max_retries=3,
    default_retry_delay=60,
)
def fetch_weather_alert_data(self, location: Optional[str] = None,
                               alert_type: Optional[str] = None,
                               is_active: bool = True,
                               **kwargs) -> Dict[str, Any]:
    task_start_time = datetime.utcnow()
    
    logger.info(f"Starting fetch_weather_alert_data task at {task_start_time}")
    logger.info(f"Parameters: location={location}, alert_type={alert_type}, is_active={is_active}")
    
    env_status = check_offline_environment()
    if env_status["is_offline"]:
        error_msg = env_status["reason"]
        logger.warning(f"fetch_weather_alert_data failed: {error_msg}")
        
        result = {
            "task_id": self.request.id,
            "status": TaskStatus.FAILURE,
            "task_name": "fetch_weather_alert_data",
            "data_type": "实时天气预警",
            "start_time": task_start_time.isoformat(),
            "end_time": datetime.utcnow().isoformat(),
            "is_offline": True,
            "error_code": "OFFLINE_ENVIRONMENT",
            "error_message": error_msg,
            "required_dependencies": [
                "外部网络连接",
                "气象数据API (如中国天气网/OpenWeatherMap)",
                "有效的API密钥",
                "天气预警数据订阅权限"
            ],
            "configuration": {
                "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
                "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
            },
            "parameters": {
                "location": location,
                "alert_type": alert_type,
                "is_active": is_active,
            }
        }
        
        self.update_state(state=TaskStatus.FAILURE, meta=result)
        return result
    
    result = {
        "task_id": self.request.id,
        "status": TaskStatus.FAILURE,
        "task_name": "fetch_weather_alert_data",
        "data_type": "实时天气预警",
        "start_time": task_start_time.isoformat(),
        "end_time": datetime.utcnow().isoformat(),
        "is_offline": False,
        "error_code": "FETCH_FAILED",
        "error_message": "当前环境不支持实际数据获取。需要实现具体的API调用逻辑。",
        "note": "此任务框架已就绪，需要接入真实的气象数据API",
        "required_dependencies": [
            "外部网络连接",
            f"数据源API: {settings.REAL_TIME_DATA_SOURCE}",
            "有效的API密钥"
        ],
    }
    
    self.update_state(state=TaskStatus.FAILURE, meta=result)
    return result


@celery_app.task(
    bind=True,
    name="tasks.fetch_weather_condition_data",
    max_retries=3,
    default_retry_delay=60,
)
def fetch_weather_condition_data(self, location: Optional[str] = None,
                                   latitude: Optional[float] = None,
                                   longitude: Optional[float] = None,
                                   **kwargs) -> Dict[str, Any]:
    task_start_time = datetime.utcnow()
    
    logger.info(f"Starting fetch_weather_condition_data task at {task_start_time}")
    logger.info(f"Parameters: location={location}, lat={latitude}, lon={longitude}")
    
    env_status = check_offline_environment()
    if env_status["is_offline"]:
        error_msg = env_status["reason"]
        logger.warning(f"fetch_weather_condition_data failed: {error_msg}")
        
        result = {
            "task_id": self.request.id,
            "status": TaskStatus.FAILURE,
            "task_name": "fetch_weather_condition_data",
            "data_type": "实时天气状况",
            "start_time": task_start_time.isoformat(),
            "end_time": datetime.utcnow().isoformat(),
            "is_offline": True,
            "error_code": "OFFLINE_ENVIRONMENT",
            "error_message": error_msg,
            "required_dependencies": [
                "外部网络连接",
                "气象数据API",
                "有效的API密钥",
                "实时天气数据订阅权限"
            ],
            "configuration": {
                "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
                "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
            },
            "parameters": {
                "location": location,
                "latitude": latitude,
                "longitude": longitude,
            }
        }
        
        self.update_state(state=TaskStatus.FAILURE, meta=result)
        return result
    
    result = {
        "task_id": self.request.id,
        "status": TaskStatus.FAILURE,
        "task_name": "fetch_weather_condition_data",
        "data_type": "实时天气状况",
        "start_time": task_start_time.isoformat(),
        "end_time": datetime.utcnow().isoformat(),
        "is_offline": False,
        "error_code": "FETCH_FAILED",
        "error_message": "当前环境不支持实际数据获取。需要实现具体的API调用逻辑。",
        "note": "此任务框架已就绪，需要接入真实的气象数据API",
        "required_dependencies": [
            "外部网络连接",
            f"数据源API: {settings.REAL_TIME_DATA_SOURCE}",
            "有效的API密钥"
        ],
    }
    
    self.update_state(state=TaskStatus.FAILURE, meta=result)
    return result
