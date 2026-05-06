import logging
from typing import Any, Dict, List, Optional
from datetime import datetime

from sqlalchemy.orm import Session

from app.services.base import BaseRealTimeService, ServiceCapability
from app.models.weather import WeatherAlert, WeatherCondition
from app.schemas.weather import (
    WeatherAlertCreate, WeatherAlertUpdate, WeatherAlertQuery,
    WeatherConditionCreate, WeatherConditionUpdate, WeatherConditionQuery,
)
from app.core.exceptions import OfflineEnvironmentException


logger = logging.getLogger(__name__)


class WeatherAlertService(BaseRealTimeService[WeatherAlert]):
    service_name: str = "WeatherAlertService"
    data_type_name: str = "实时天气预警数据"
    
    required_dependencies: List[str] = [
        "外部网络连接",
        "气象数据API (如中国天气网/OpenWeatherMap)",
        "有效的API密钥",
        "天气预警数据订阅权限"
    ]
    
    def __init__(self, db: Session):
        super().__init__(db)
    
    @property
    def model(self) -> type:
        return WeatherAlert
    
    def _model_from_schema(self, schema: WeatherAlertCreate) -> WeatherAlert:
        return WeatherAlert(
            alert_id=schema.alert_id,
            alert_type=schema.alert_type,
            alert_level=schema.alert_level,
            location=schema.location,
            latitude=schema.latitude,
            longitude=schema.longitude,
            title=schema.title,
            content=schema.content,
            instructions=schema.instructions,
            issue_time=schema.issue_time,
            valid_from=schema.valid_from,
            valid_to=schema.valid_to,
            is_active=schema.is_active,
            cancel_time=schema.cancel_time,
            source=schema.source,
            data_timestamp=schema.data_timestamp,
        )
    
    def _fetch_real_time_data(self, location: Optional[str] = None,
                                alert_type: Optional[str] = None,
                                is_active: bool = True,
                                **kwargs) -> Dict[str, Any]:
        raise OfflineEnvironmentException(data_type=self.data_type_name)
    
    def query(self, query_params: WeatherAlertQuery, skip: int = 0, limit: int = 100) -> List[WeatherAlert]:
        query = self.db.query(WeatherAlert)
        
        if query_params.alert_type:
            query = query.filter(WeatherAlert.alert_type == query_params.alert_type)
        
        if query_params.alert_level:
            query = query.filter(WeatherAlert.alert_level == query_params.alert_level)
        
        if query_params.location:
            query = query.filter(WeatherAlert.location.contains(query_params.location))
        
        if query_params.is_active:
            query = query.filter(WeatherAlert.is_active == query_params.is_active)
        
        if query_params.start_time:
            query = query.filter(WeatherAlert.issue_time >= query_params.start_time)
        
        if query_params.end_time:
            query = query.filter(WeatherAlert.issue_time <= query_params.end_time)
        
        return query.order_by(WeatherAlert.issue_time.desc()).offset(skip).limit(limit).all()
    
    def get_active_alerts(self, location: Optional[str] = None) -> List[WeatherAlert]:
        query = self.db.query(WeatherAlert).filter(WeatherAlert.is_active == "是")
        if location:
            query = query.filter(WeatherAlert.location.contains(location))
        return query.order_by(WeatherAlert.issue_time.desc()).all()
    
    def update(self, id: int, obj_in: WeatherAlertUpdate) -> Optional[WeatherAlert]:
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


class WeatherConditionService(BaseRealTimeService[WeatherCondition]):
    service_name: str = "WeatherConditionService"
    data_type_name: str = "实时天气状况数据"
    
    required_dependencies: List[str] = [
        "外部网络连接",
        "气象数据API",
        "有效的API密钥",
        "实时天气数据订阅权限"
    ]
    
    def __init__(self, db: Session):
        super().__init__(db)
    
    @property
    def model(self) -> type:
        return WeatherCondition
    
    def _model_from_schema(self, schema: WeatherConditionCreate) -> WeatherCondition:
        return WeatherCondition(
            location=schema.location,
            latitude=schema.latitude,
            longitude=schema.longitude,
            weather=schema.weather,
            temperature=schema.temperature,
            feels_like=schema.feels_like,
            humidity=schema.humidity,
            wind_direction=schema.wind_direction,
            wind_speed=schema.wind_speed,
            wind_level=schema.wind_level,
            visibility=schema.visibility,
            pressure=schema.pressure,
            uv_index=schema.uv_index,
            precipitation=schema.precipitation,
            precipitation_probability=schema.precipitation_probability,
            source=schema.source,
            data_timestamp=schema.data_timestamp,
        )
    
    def _fetch_real_time_data(self, location: Optional[str] = None,
                                latitude: Optional[float] = None,
                                longitude: Optional[float] = None,
                                **kwargs) -> Dict[str, Any]:
        raise OfflineEnvironmentException(data_type=self.data_type_name)
    
    def query(self, query_params: WeatherConditionQuery, skip: int = 0, limit: int = 100) -> List[WeatherCondition]:
        query = self.db.query(WeatherCondition)
        
        if query_params.location:
            query = query.filter(WeatherCondition.location.contains(query_params.location))
        
        if query_params.weather:
            query = query.filter(WeatherCondition.weather == query_params.weather)
        
        if query_params.min_temperature is not None:
            query = query.filter(WeatherCondition.temperature >= query_params.min_temperature)
        
        if query_params.max_temperature is not None:
            query = query.filter(WeatherCondition.temperature <= query_params.max_temperature)
        
        if query_params.start_time:
            query = query.filter(WeatherCondition.data_timestamp >= query_params.start_time)
        
        if query_params.end_time:
            query = query.filter(WeatherCondition.data_timestamp <= query_params.end_time)
        
        return query.order_by(WeatherCondition.data_timestamp.desc()).offset(skip).limit(limit).all()
    
    def get_latest_by_location(self, location: str) -> Optional[WeatherCondition]:
        return self.db.query(WeatherCondition).filter(
            WeatherCondition.location == location
        ).order_by(WeatherCondition.data_timestamp.desc()).first()
    
    def update(self, id: int, obj_in: WeatherConditionUpdate) -> Optional[WeatherCondition]:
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


def get_weather_alert_service(db: Session) -> WeatherAlertService:
    return WeatherAlertService(db)


def get_weather_condition_service(db: Session) -> WeatherConditionService:
    return WeatherConditionService(db)
