from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class BusArrivalBase(BaseModel):
    line_name: str = Field(..., description="公交线路名称")
    line_number: Optional[str] = Field(default=None, description="线路编号")
    station_name: str = Field(..., description="站点名称")
    station_id: Optional[str] = Field(default=None, description="站点ID")
    station_sequence: Optional[int] = Field(default=None, description="站点在线路中的序号")
    bus_plate: Optional[str] = Field(default=None, description="公交车牌号")
    bus_id: Optional[str] = Field(default=None, description="车辆ID")
    current_station: Optional[str] = Field(default=None, description="当前所在站点")
    stations_remaining: Optional[int] = Field(default=None, description="剩余站数")
    distance_remaining: Optional[float] = Field(default=None, description="剩余距离 (公里)")
    eta_minutes: int = Field(..., description="预计到达时间 (分钟)")
    is_delayed: str = Field(default="否", description="是否延误: 是/否")
    delay_reason: Optional[str] = Field(default=None, description="延误原因")
    source: Optional[str] = Field(default=None, description="数据来源")
    data_timestamp: datetime = Field(..., description="数据采集时间")


class BusArrivalCreate(BusArrivalBase):
    pass


class BusArrivalUpdate(BaseModel):
    line_name: Optional[str] = Field(default=None)
    station_name: Optional[str] = Field(default=None)
    current_station: Optional[str] = Field(default=None)
    stations_remaining: Optional[int] = Field(default=None)
    distance_remaining: Optional[float] = Field(default=None)
    eta_minutes: Optional[int] = Field(default=None)
    is_delayed: Optional[str] = Field(default=None)
    delay_reason: Optional[str] = Field(default=None)


class BusArrivalResponse(BusArrivalBase):
    id: int = Field(..., description="ID")
    created_at: datetime = Field(..., description="创建时间")
    updated_at: datetime = Field(..., description="更新时间")
    
    class Config:
        from_attributes = True


class BusQuery(BaseModel):
    line_name: Optional[str] = Field(default=None, description="线路名称关键词")
    line_number: Optional[str] = Field(default=None, description="线路编号")
    station_name: Optional[str] = Field(default=None, description="站点名称关键词")
    station_id: Optional[str] = Field(default=None, description="站点ID")
    bus_id: Optional[str] = Field(default=None, description="车辆ID")
    is_delayed: Optional[str] = Field(default=None, description="是否延误")
    max_eta_minutes: Optional[int] = Field(default=None, gt=0, description="最大预计到达时间 (分钟)")
    start_time: Optional[datetime] = Field(default=None, description="开始时间")
    end_time: Optional[datetime] = Field(default=None, description="结束时间")
