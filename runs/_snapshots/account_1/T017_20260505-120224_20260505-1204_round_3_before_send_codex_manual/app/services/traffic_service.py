import logging
from typing import Any, Dict, List, Optional
from datetime import datetime

from sqlalchemy.orm import Session

from app.services.base import BaseRealTimeService, ServiceCapability
from app.services.http_client import TrafficAPIClient
from app.models.traffic import TrafficCondition
from app.schemas.traffic import TrafficConditionCreate, TrafficConditionUpdate, TrafficQuery
from app.core.exceptions import (
    OfflineEnvironmentException,
    DataSourceUnavailableException,
    InvalidParameterException,
)


logger = logging.getLogger(__name__)


class TrafficConditionService(BaseRealTimeService[TrafficCondition]):
    service_name: str = "TrafficConditionService"
    data_type_name: str = "实时地图路况数据"
    
    required_dependencies: List[str] = [
        "外部网络连接",
        "地图数据API (如高德/百度/腾讯地图)",
        "有效的API密钥",
        "实时交通数据订阅权限"
    ]
    
    def __init__(self, db: Session):
        super().__init__(db)
    
    @property
    def model(self) -> type:
        return TrafficCondition
    
    def _model_from_schema(self, schema: TrafficConditionCreate) -> TrafficCondition:
        return TrafficCondition(
            location=schema.location,
            latitude=schema.latitude,
            longitude=schema.longitude,
            status=schema.status,
            speed=schema.speed,
            congestion_level=schema.congestion_level,
            travel_time=schema.travel_time,
            distance=schema.distance,
            source=schema.source,
            data_timestamp=schema.data_timestamp,
        )
    
    async def _fetch_real_time_data(self, location: Optional[str] = None, 
                                      latitude: Optional[float] = None,
                                      longitude: Optional[float] = None,
                                      **kwargs) -> Dict[str, Any]:
        if not location and (latitude is None or longitude is None):
            raise InvalidParameterException(
                param_name="location 或 latitude/longitude",
                reason="必须提供位置名称或经纬度坐标"
            )
        
        try:
            client = TrafficAPIClient()
        except ValueError as e:
            logger.error(f"Failed to initialize TrafficAPIClient: {str(e)}")
            raise DataSourceUnavailableException(source_name="实时地图路况API")
        
        async with client:
            if location:
                api_response = await client.get_traffic_by_location(
                    location=location,
                    latitude=latitude,
                    longitude=longitude
                )
            else:
                api_response = await client.get_traffic_by_location(
                    location="",
                    latitude=latitude,
                    longitude=longitude
                )
        
        result = {
            "location": location,
            "latitude": latitude,
            "longitude": longitude,
            "data_source": "TrafficAPI",
            "fetch_timestamp": api_response.timestamp,
            "response_time_ms": api_response.response_time_ms,
            "raw_data": api_response.data,
        }
        
        if "status" in api_response.data:
            result["status"] = api_response.data["status"]
        if "congestion_level" in api_response.data:
            result["congestion_level"] = api_response.data["congestion_level"]
        if "speed" in api_response.data:
            result["speed"] = api_response.data["speed"]
        if "travel_time" in api_response.data:
            result["travel_time"] = api_response.data["travel_time"]
        
        return result
    
    def query(self, query_params: TrafficQuery, skip: int = 0, limit: int = 100) -> List[TrafficCondition]:
        query = self.db.query(TrafficCondition)
        
        if query_params.location:
            query = query.filter(TrafficCondition.location.contains(query_params.location))
        
        if query_params.status:
            query = query.filter(TrafficCondition.status == query_params.status)
        
        if query_params.min_congestion_level is not None:
            query = query.filter(TrafficCondition.congestion_level >= query_params.min_congestion_level)
        
        if query_params.max_congestion_level is not None:
            query = query.filter(TrafficCondition.congestion_level <= query_params.max_congestion_level)
        
        if query_params.start_time:
            query = query.filter(TrafficCondition.data_timestamp >= query_params.start_time)
        
        if query_params.end_time:
            query = query.filter(TrafficCondition.data_timestamp <= query_params.end_time)
        
        return query.order_by(TrafficCondition.data_timestamp.desc()).offset(skip).limit(limit).all()
    
    def update(self, id: int, obj_in: TrafficConditionUpdate) -> Optional[TrafficCondition]:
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


def get_traffic_service(db: Session) -> TrafficConditionService:
    return TrafficConditionService(db)
