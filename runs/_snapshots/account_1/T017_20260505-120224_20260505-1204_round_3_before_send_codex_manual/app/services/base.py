import logging
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional, TypeVar, Generic
from dataclasses import dataclass
from enum import Enum

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import (
    OfflineEnvironmentException,
    DataSourceUnavailableException,
    ServiceUnavailableException,
)


logger = logging.getLogger(__name__)


class ServiceCapability(str, Enum):
    AVAILABLE = "available"
    OFFLINE_ENVIRONMENT = "offline_environment"
    DATA_SOURCE_MISSING = "data_source_missing"
    CONFIGURATION_ERROR = "configuration_error"
    DEPENDENCY_UNAVAILABLE = "dependency_unavailable"


@dataclass
class ServiceStatus:
    service_name: str
    capability: ServiceCapability
    is_available: bool
    reason: str
    required_dependencies: List[str]
    configuration: Dict[str, Any]
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "service_name": self.service_name,
            "capability": self.capability.value,
            "is_available": self.is_available,
            "reason": self.reason,
            "required_dependencies": self.required_dependencies,
            "configuration": self.configuration,
        }


ModelType = TypeVar("ModelType")


class BaseRealTimeService(ABC, Generic[ModelType]):
    service_name: str = "BaseRealTimeService"
    data_type_name: str = "实时数据"
    
    required_dependencies: List[str] = [
        "外部网络连接",
        "第三方数据API",
        "有效的API密钥/认证"
    ]
    
    def __init__(self, db: Session):
        self.db = db
        self._status: Optional[ServiceStatus] = None
    
    def get_service_status(self) -> ServiceStatus:
        if self._status is not None:
            return self._status
        
        capability, reason, config = self._check_capability()
        
        self._status = ServiceStatus(
            service_name=self.service_name,
            capability=capability,
            is_available=capability == ServiceCapability.AVAILABLE,
            reason=reason,
            required_dependencies=self.required_dependencies,
            configuration=config,
        )
        
        return self._status
    
    def _check_capability(self) -> tuple[ServiceCapability, str, Dict[str, Any]]:
        configuration = {
            "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
            "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
            "service_name": self.service_name,
            "data_type": self.data_type_name,
        }
        
        if not settings.REAL_TIME_DATA_ENABLED:
            return (
                ServiceCapability.OFFLINE_ENVIRONMENT,
                f"实时数据功能已禁用 (REAL_TIME_DATA_ENABLED=False)。当前处于完全离线环境，无法获取{self.data_type_name}。",
                configuration,
            )
        
        if not self._is_service_configured():
            return (
                ServiceCapability.DATA_SOURCE_MISSING,
                f"未配置{self.data_type_name}数据源。请配置有效的数据API地址和密钥。",
                configuration,
            )
        
        return ServiceCapability.AVAILABLE, "服务可用", configuration
    
    def _is_service_configured(self) -> bool:
        if self.service_name == "TrafficConditionService":
            return settings.is_traffic_service_available()
        elif self.service_name == "BusArrivalService":
            return settings.is_bus_service_available()
        elif self.service_name in ["WeatherAlertService", "WeatherConditionService"]:
            return settings.is_weather_service_available()
        else:
            return settings.REAL_TIME_DATA_SOURCE is not None
    
    def ensure_available(self) -> None:
        status = self.get_service_status()
        
        if not status.is_available:
            logger.warning(
                f"Service {self.service_name} unavailable: {status.reason}. "
                f"Capability: {status.capability.value}"
            )
            
            if status.capability == ServiceCapability.OFFLINE_ENVIRONMENT:
                raise OfflineEnvironmentException(data_type=self.data_type_name)
            elif status.capability == ServiceCapability.DATA_SOURCE_MISSING:
                raise DataSourceUnavailableException(
                    source_name=settings.REAL_TIME_DATA_SOURCE or "未配置"
                )
            else:
                raise ServiceUnavailableException(
                    detail=f"{self.service_name} 不可用: {status.reason}"
                )
    
    @abstractmethod
    async def _fetch_real_time_data(self, *args, **kwargs) -> Any:
        pass
    
    async def get_real_time_data(self, *args, **kwargs) -> Any:
        self.ensure_available()
        
        logger.info(
            f"Fetching real-time data from {self.service_name}",
            extra={
                "service_name": self.service_name,
                "data_type": self.data_type_name,
                "args": args,
                "kwargs": {k: v for k, v in kwargs.items() if k not in ["api_key", "key", "token"]}
            }
        )
        
        try:
            result = await self._fetch_real_time_data(*args, **kwargs)
            
            logger.info(
                f"Successfully fetched real-time data from {self.service_name}",
                extra={
                    "service_name": self.service_name,
                    "data_type": self.data_type_name,
                }
            )
            
            return result
            
        except Exception as e:
            logger.error(
                f"Failed to fetch real-time data from {self.service_name}: {str(e)}",
                extra={
                    "service_name": self.service_name,
                    "data_type": self.data_type_name,
                    "error_type": type(e).__name__,
                    "error": str(e),
                }
            )
            raise
    
    def create(self, obj_in: Any) -> ModelType:
        db_obj = self._model_from_schema(obj_in)
        self.db.add(db_obj)
        self.db.commit()
        self.db.refresh(db_obj)
        return db_obj
    
    def get_by_id(self, id: int) -> Optional[ModelType]:
        return self.db.query(self.model).filter(self.model.id == id).first()
    
    def list(self, skip: int = 0, limit: int = 100) -> List[ModelType]:
        return self.db.query(self.model).offset(skip).limit(limit).all()
    
    def count(self) -> int:
        return self.db.query(self.model).count()
    
    @abstractmethod
    def _model_from_schema(self, schema: Any) -> ModelType:
        pass
    
    @property
    @abstractmethod
    def model(self) -> type:
        pass
