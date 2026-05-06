import logging
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional, TypeVar, Generic
from dataclasses import dataclass, field
from enum import Enum
from datetime import datetime, timedelta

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


class DataFreshnessStatus(str, Enum):
    FRESH = "fresh"
    STALE = "stale"
    EXPIRED = "expired"
    UNKNOWN = "unknown"


@dataclass
class DataFreshnessInfo:
    data_type: str
    status: DataFreshnessStatus
    last_fetch_time: Optional[datetime] = None
    data_timestamp: Optional[datetime] = None
    max_allowed_age_seconds: int = 300
    actual_age_seconds: Optional[float] = None
    is_offline_mode: bool = False
    verification_details: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "data_type": self.data_type,
            "status": self.status.value,
            "last_fetch_time": self.last_fetch_time.isoformat() if self.last_fetch_time else None,
            "data_timestamp": self.data_timestamp.isoformat() if self.data_timestamp else None,
            "max_allowed_age_seconds": self.max_allowed_age_seconds,
            "actual_age_seconds": self.actual_age_seconds,
            "is_offline_mode": self.is_offline_mode,
            "is_fresh": self.status == DataFreshnessStatus.FRESH,
            "verification_details": self.verification_details,
        }


@dataclass
class ServiceStatus:
    service_name: str
    capability: ServiceCapability
    is_available: bool
    reason: str
    required_dependencies: List[str]
    configuration: Dict[str, Any]
    data_freshness: Optional[DataFreshnessInfo] = None
    
    def to_dict(self) -> Dict[str, Any]:
        result = {
            "service_name": self.service_name,
            "capability": self.capability.value,
            "is_available": self.is_available,
            "reason": self.reason,
            "required_dependencies": self.required_dependencies,
            "configuration": self.configuration,
        }
        if self.data_freshness:
            result["data_freshness"] = self.data_freshness.to_dict()
        return result


ModelType = TypeVar("ModelType")
CreateSchemaType = TypeVar("CreateSchemaType")
UpdateSchemaType = TypeVar("UpdateSchemaType")


class BaseCRUDService(ABC, Generic[ModelType, CreateSchemaType, UpdateSchemaType]):
    def __init__(self, db: Session):
        self.db = db
    
    @property
    @abstractmethod
    def model(self) -> type:
        pass
    
    @abstractmethod
    def _model_from_schema(self, schema: CreateSchemaType) -> ModelType:
        pass
    
    def create(self, obj_in: CreateSchemaType) -> ModelType:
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
    
    def update(self, id: int, obj_in: UpdateSchemaType) -> Optional[ModelType]:
        db_obj = self.get_by_id(id)
        if not db_obj:
            return None
        
        update_data = obj_in.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(db_obj, key, value)
        
        self.db.commit()
        self.db.refresh(db_obj)
        return db_obj
    
    def delete(self, id: int) -> bool:
        db_obj = self.get_by_id(id)
        if not db_obj:
            return False
        
        self.db.delete(db_obj)
        self.db.commit()
        return True


class BaseRealTimeService(BaseCRUDService[ModelType, CreateSchemaType, UpdateSchemaType], ABC):
    service_name: str = "BaseRealTimeService"
    data_type_name: str = "实时数据"
    max_data_age_seconds: int = 300
    
    required_dependencies: List[str] = [
        "外部网络连接",
        "第三方数据API",
        "有效的API密钥/认证"
    ]
    
    def __init__(self, db: Session):
        super().__init__(db)
        self._status: Optional[ServiceStatus] = None
        self._last_fetch_time: Optional[datetime] = None
        self._last_data_timestamp: Optional[datetime] = None
        self._fetch_count: int = 0
        self._fetch_failures: int = 0
    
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
            data_freshness=self._get_data_freshness_info(),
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
        check_func = getattr(settings, f"is_{self._get_service_identifier()}_available", None)
        if callable(check_func):
            return check_func()
        return settings.REAL_TIME_DATA_SOURCE is not None
    
    def _get_service_identifier(self) -> str:
        name_map = {
            "TrafficConditionService": "traffic_service",
            "BusArrivalService": "bus_service",
            "WeatherAlertService": "weather_service",
            "WeatherConditionService": "weather_service",
        }
        return name_map.get(self.service_name, "unknown")
    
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
    
    def _get_data_freshness_info(self) -> DataFreshnessInfo:
        is_offline = not settings.REAL_TIME_DATA_ENABLED
        
        if self._last_data_timestamp:
            actual_age = (datetime.utcnow() - self._last_data_timestamp).total_seconds()
        elif self._last_fetch_time:
            actual_age = (datetime.utcnow() - self._last_fetch_time).total_seconds()
        else:
            actual_age = None
        
        if actual_age is None:
            status = DataFreshnessStatus.UNKNOWN
        elif actual_age <= self.max_data_age_seconds:
            status = DataFreshnessStatus.FRESH
        elif actual_age <= self.max_data_age_seconds * 3:
            status = DataFreshnessStatus.STALE
        else:
            status = DataFreshnessStatus.EXPIRED
        
        verification_details = {
            "fetch_count": self._fetch_count,
            "fetch_failures": self._fetch_failures,
            "max_allowed_age_seconds": self.max_data_age_seconds,
            "verified_at": datetime.utcnow().isoformat(),
        }
        
        return DataFreshnessInfo(
            data_type=self.data_type_name,
            status=status,
            last_fetch_time=self._last_fetch_time,
            data_timestamp=self._last_data_timestamp,
            max_allowed_age_seconds=self.max_data_age_seconds,
            actual_age_seconds=actual_age,
            is_offline_mode=is_offline,
            verification_details=verification_details,
        )
    
    def verify_data_freshness(self, data_timestamp: Optional[datetime] = None) -> DataFreshnessInfo:
        if data_timestamp:
            self._last_data_timestamp = data_timestamp
        
        return self._get_data_freshness_info()
    
    def _record_fetch_success(self, data_timestamp: Optional[datetime] = None):
        self._last_fetch_time = datetime.utcnow()
        if data_timestamp:
            self._last_data_timestamp = data_timestamp
        self._fetch_count += 1
        self._status = None
    
    def _record_fetch_failure(self):
        self._fetch_failures += 1
        self._status = None
    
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
            
            data_timestamp = self._extract_timestamp_from_result(result)
            self._record_fetch_success(data_timestamp)
            
            freshness_info = self._get_data_freshness_info()
            result["_freshness_verification"] = freshness_info.to_dict()
            
            logger.info(
                f"Successfully fetched real-time data from {self.service_name}",
                extra={
                    "service_name": self.service_name,
                    "data_type": self.data_type_name,
                    "freshness_status": freshness_info.status.value,
                }
            )
            
            return result
            
        except Exception as e:
            self._record_fetch_failure()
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
    
    def _extract_timestamp_from_result(self, result: Dict[str, Any]) -> Optional[datetime]:
        timestamp_str = result.get("fetch_timestamp") or result.get("timestamp")
        if timestamp_str:
            try:
                if isinstance(timestamp_str, str):
                    return datetime.fromisoformat(timestamp_str.replace("Z", "+00:00"))
                elif isinstance(timestamp_str, datetime):
                    return timestamp_str
            except (ValueError, TypeError):
                pass
        
        data_timestamp = result.get("data_timestamp")
        if data_timestamp:
            try:
                if isinstance(data_timestamp, str):
                    return datetime.fromisoformat(data_timestamp.replace("Z", "+00:00"))
                elif isinstance(data_timestamp, datetime):
                    return data_timestamp
            except (ValueError, TypeError):
                pass
        
        return None
