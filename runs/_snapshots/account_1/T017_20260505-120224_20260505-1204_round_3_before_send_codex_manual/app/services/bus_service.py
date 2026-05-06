import logging
from typing import Any, Dict, List, Optional
from datetime import datetime

from sqlalchemy.orm import Session

from app.services.base import BaseRealTimeService, ServiceCapability
from app.services.http_client import BusAPIClient
from app.models.bus import BusArrival
from app.schemas.bus import BusArrivalCreate, BusArrivalUpdate, BusQuery
from app.core.exceptions import (
    OfflineEnvironmentException,
    DataSourceUnavailableException,
    InvalidParameterException,
)


logger = logging.getLogger(__name__)


class BusArrivalService(BaseRealTimeService[BusArrival]):
    service_name: str = "BusArrivalService"
    data_type_name: str = "实时公交到站数据"
    
    required_dependencies: List[str] = [
        "外部网络连接",
        "公交实时数据API (如城市公交系统API)",
        "有效的API密钥",
        "公交实时数据订阅权限"
    ]
    
    def __init__(self, db: Session):
        super().__init__(db)
    
    @property
    def model(self) -> type:
        return BusArrival
    
    def _model_from_schema(self, schema: BusArrivalCreate) -> BusArrival:
        return BusArrival(
            line_name=schema.line_name,
            line_number=schema.line_number,
            station_name=schema.station_name,
            station_id=schema.station_id,
            station_sequence=schema.station_sequence,
            bus_plate=schema.bus_plate,
            bus_id=schema.bus_id,
            current_station=schema.current_station,
            stations_remaining=schema.stations_remaining,
            distance_remaining=schema.distance_remaining,
            eta_minutes=schema.eta_minutes,
            is_delayed=schema.is_delayed,
            delay_reason=schema.delay_reason,
            source=schema.source,
            data_timestamp=schema.data_timestamp,
        )
    
    async def _fetch_real_time_data(self, line_name: Optional[str] = None,
                                      station_name: Optional[str] = None,
                                      bus_id: Optional[str] = None,
                                      **kwargs) -> Dict[str, Any]:
        if not line_name and not station_name and not bus_id:
            raise InvalidParameterException(
                param_name="line_name 或 station_name 或 bus_id",
                reason="必须提供至少一个查询参数"
            )
        
        try:
            client = BusAPIClient()
        except ValueError as e:
            logger.error(f"Failed to initialize BusAPIClient: {str(e)}")
            raise DataSourceUnavailableException(source_name="实时公交到站API")
        
        async with client:
            api_response = await client.get_bus_arrival(
                line_name=line_name,
                station_name=station_name,
                bus_id=bus_id
            )
        
        result = {
            "line_name": line_name,
            "station_name": station_name,
            "bus_id": bus_id,
            "data_source": "BusAPI",
            "fetch_timestamp": api_response.timestamp,
            "response_time_ms": api_response.response_time_ms,
            "raw_data": api_response.data,
        }
        
        if "arrivals" in api_response.data:
            result["arrivals"] = api_response.data["arrivals"]
        elif "buses" in api_response.data:
            result["arrivals"] = api_response.data["buses"]
        
        if "station_info" in api_response.data:
            result["station_info"] = api_response.data["station_info"]
        if "line_info" in api_response.data:
            result["line_info"] = api_response.data["line_info"]
        
        return result
    
    def query(self, query_params: BusQuery, skip: int = 0, limit: int = 100) -> List[BusArrival]:
        query = self.db.query(BusArrival)
        
        if query_params.line_name:
            query = query.filter(BusArrival.line_name.contains(query_params.line_name))
        
        if query_params.line_number:
            query = query.filter(BusArrival.line_number == query_params.line_number)
        
        if query_params.station_name:
            query = query.filter(BusArrival.station_name.contains(query_params.station_name))
        
        if query_params.station_id:
            query = query.filter(BusArrival.station_id == query_params.station_id)
        
        if query_params.bus_id:
            query = query.filter(BusArrival.bus_id == query_params.bus_id)
        
        if query_params.is_delayed:
            query = query.filter(BusArrival.is_delayed == query_params.is_delayed)
        
        if query_params.max_eta_minutes is not None:
            query = query.filter(BusArrival.eta_minutes <= query_params.max_eta_minutes)
        
        if query_params.start_time:
            query = query.filter(BusArrival.data_timestamp >= query_params.start_time)
        
        if query_params.end_time:
            query = query.filter(BusArrival.data_timestamp <= query_params.end_time)
        
        return query.order_by(BusArrival.eta_minutes.asc()).offset(skip).limit(limit).all()
    
    def get_by_line_and_station(self, line_name: str, station_name: str) -> List[BusArrival]:
        return self.db.query(BusArrival).filter(
            BusArrival.line_name == line_name,
            BusArrival.station_name == station_name
        ).order_by(BusArrival.eta_minutes.asc()).all()
    
    def update(self, id: int, obj_in: BusArrivalUpdate) -> Optional[BusArrival]:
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


def get_bus_service(db: Session) -> BusArrivalService:
    return BusArrivalService(db)
