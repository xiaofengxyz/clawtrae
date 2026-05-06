from sqlalchemy import Column, String, Integer, Float, DateTime, Text
from app.models.base import BaseModel


class BusArrival(BaseModel):
    line_name = Column(String(100), nullable=False, index=True, comment="公交线路名称")
    line_number = Column(String(50), index=True, comment="线路编号")
    
    station_name = Column(String(255), nullable=False, index=True, comment="站点名称")
    station_id = Column(String(100), index=True, comment="站点ID")
    station_sequence = Column(Integer, comment="站点在线路中的序号")
    
    bus_plate = Column(String(50), comment="公交车牌号")
    bus_id = Column(String(100), index=True, comment="车辆ID")
    
    current_station = Column(String(255), comment="当前所在站点")
    stations_remaining = Column(Integer, comment="剩余站数")
    distance_remaining = Column(Float, comment="剩余距离 (公里)")
    
    eta_minutes = Column(Integer, nullable=False, comment="预计到达时间 (分钟)")
    is_delayed = Column(String(10), default="否", comment="是否延误: 是/否")
    delay_reason = Column(String(255), comment="延误原因")
    
    source = Column(String(100), comment="数据来源")
    raw_data = Column(Text, comment="原始数据JSON")
    
    data_timestamp = Column(DateTime, nullable=False, comment="数据采集时间")
    
    def __repr__(self):
        return f"<BusArrival(id={self.id}, line='{self.line_name}', station='{self.station_name}', eta={self.eta_minutes}min)>"
