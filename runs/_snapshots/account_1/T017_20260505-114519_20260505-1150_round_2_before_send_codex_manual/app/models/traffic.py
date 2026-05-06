from sqlalchemy import Column, String, Integer, Float, DateTime, Text
from app.models.base import BaseModel


class TrafficCondition(BaseModel):
    location = Column(String(255), nullable=False, index=True, comment="位置/路段名称")
    latitude = Column(Float, comment="纬度")
    longitude = Column(Float, comment="经度")
    
    status = Column(String(50), nullable=False, comment="路况状态: 畅通/缓行/拥堵/严重拥堵")
    speed = Column(Float, comment="当前平均速度 (km/h)")
    congestion_level = Column(Integer, comment="拥堵等级: 0-4")
    
    travel_time = Column(Integer, comment="预计通行时间 (秒)")
    distance = Column(Float, comment="路段距离 (公里)")
    
    source = Column(String(100), comment="数据来源")
    raw_data = Column(Text, comment="原始数据JSON")
    
    data_timestamp = Column(DateTime, nullable=False, comment="数据采集时间")
    
    def __repr__(self):
        return f"<TrafficCondition(id={self.id}, location='{self.location}', status='{self.status}')>"
