from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class TrafficConditionBase(BaseModel):
    location: str = Field(..., description="位置/路段名称")
    latitude: Optional[float] = Field(default=None, description="纬度")
    longitude: Optional[float] = Field(default=None, description="经度")
    status: str = Field(..., description="路况状态: 畅通/缓行/拥堵/严重拥堵")
    speed: Optional[float] = Field(default=None, description="当前平均速度 (km/h)")
    congestion_level: Optional[int] = Field(default=None, description="拥堵等级: 0-4")
    travel_time: Optional[int] = Field(default=None, description="预计通行时间 (秒)")
    distance: Optional[float] = Field(default=None, description="路段距离 (公里)")
    source: Optional[str] = Field(default=None, description="数据来源")
    data_timestamp: datetime = Field(..., description="数据采集时间")


class TrafficConditionCreate(TrafficConditionBase):
    pass


class TrafficConditionUpdate(BaseModel):
    location: Optional[str] = Field(default=None)
    latitude: Optional[float] = Field(default=None)
    longitude: Optional[float] = Field(default=None)
    status: Optional[str] = Field(default=None)
    speed: Optional[float] = Field(default=None)
    congestion_level: Optional[int] = Field(default=None)
    travel_time: Optional[int] = Field(default=None)
    distance: Optional[float] = Field(default=None)


class TrafficConditionResponse(TrafficConditionBase):
    id: int = Field(..., description="ID")
    created_at: datetime = Field(..., description="创建时间")
    updated_at: datetime = Field(..., description="更新时间")
    
    class Config:
        from_attributes = True


class TrafficQuery(BaseModel):
    location: Optional[str] = Field(default=None, description="位置关键词")
    status: Optional[str] = Field(default=None, description="路况状态")
    min_congestion_level: Optional[int] = Field(default=None, ge=0, le=4, description="最小拥堵等级")
    max_congestion_level: Optional[int] = Field(default=None, ge=0, le=4, description="最大拥堵等级")
    start_time: Optional[datetime] = Field(default=None, description="开始时间")
    end_time: Optional[datetime] = Field(default=None, description="结束时间")
