from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class WeatherAlertBase(BaseModel):
    alert_id: Optional[str] = Field(default=None, description="预警ID")
    alert_type: str = Field(..., description="预警类型: 暴雨/台风/高温/寒潮/雷电等")
    alert_level: str = Field(..., description="预警级别: 蓝色/黄色/橙色/红色")
    location: str = Field(..., description="预警发布区域")
    latitude: Optional[float] = Field(default=None, description="纬度")
    longitude: Optional[float] = Field(default=None, description="经度")
    title: str = Field(..., description="预警标题")
    content: str = Field(..., description="预警详细内容")
    instructions: Optional[str] = Field(default=None, description="防御指南")
    issue_time: datetime = Field(..., description="发布时间")
    valid_from: datetime = Field(..., description="生效开始时间")
    valid_to: Optional[datetime] = Field(default=None, description="生效结束时间")
    is_active: str = Field(default="是", description="是否生效: 是/否")
    cancel_time: Optional[datetime] = Field(default=None, description="解除时间")
    source: Optional[str] = Field(default=None, description="数据来源")
    data_timestamp: datetime = Field(..., description="数据采集时间")


class WeatherAlertCreate(WeatherAlertBase):
    pass


class WeatherAlertUpdate(BaseModel):
    alert_type: Optional[str] = Field(default=None)
    alert_level: Optional[str] = Field(default=None)
    location: Optional[str] = Field(default=None)
    title: Optional[str] = Field(default=None)
    content: Optional[str] = Field(default=None)
    instructions: Optional[str] = Field(default=None)
    is_active: Optional[str] = Field(default=None)
    cancel_time: Optional[datetime] = Field(default=None)


class WeatherAlertResponse(WeatherAlertBase):
    id: int = Field(..., description="ID")
    created_at: datetime = Field(..., description="创建时间")
    updated_at: datetime = Field(..., description="更新时间")
    
    class Config:
        from_attributes = True


class WeatherConditionBase(BaseModel):
    location: str = Field(..., description="地点")
    latitude: Optional[float] = Field(default=None, description="纬度")
    longitude: Optional[float] = Field(default=None, description="经度")
    weather: str = Field(..., description="天气状况: 晴/多云/阴/雨/雪等")
    temperature: float = Field(..., description="当前温度 (摄氏度)")
    feels_like: Optional[float] = Field(default=None, description="体感温度 (摄氏度)")
    humidity: Optional[int] = Field(default=None, description="相对湿度 (%)")
    wind_direction: Optional[str] = Field(default=None, description="风向")
    wind_speed: Optional[float] = Field(default=None, description="风速 (m/s)")
    wind_level: Optional[str] = Field(default=None, description="风力等级")
    visibility: Optional[float] = Field(default=None, description="能见度 (公里)")
    pressure: Optional[int] = Field(default=None, description="气压 (hPa)")
    uv_index: Optional[int] = Field(default=None, description="紫外线指数")
    precipitation: Optional[float] = Field(default=None, description="降水量 (mm)")
    precipitation_probability: Optional[int] = Field(default=None, description="降水概率 (%)")
    source: Optional[str] = Field(default=None, description="数据来源")
    data_timestamp: datetime = Field(..., description="数据采集时间")


class WeatherConditionCreate(WeatherConditionBase):
    pass


class WeatherConditionUpdate(BaseModel):
    location: Optional[str] = Field(default=None)
    weather: Optional[str] = Field(default=None)
    temperature: Optional[float] = Field(default=None)
    feels_like: Optional[float] = Field(default=None)
    humidity: Optional[int] = Field(default=None)
    wind_direction: Optional[str] = Field(default=None)
    wind_speed: Optional[float] = Field(default=None)
    visibility: Optional[float] = Field(default=None)
    pressure: Optional[int] = Field(default=None)


class WeatherConditionResponse(WeatherConditionBase):
    id: int = Field(..., description="ID")
    created_at: datetime = Field(..., description="创建时间")
    updated_at: datetime = Field(..., description="更新时间")
    
    class Config:
        from_attributes = True


class WeatherAlertQuery(BaseModel):
    alert_type: Optional[str] = Field(default=None, description="预警类型")
    alert_level: Optional[str] = Field(default=None, description="预警级别")
    location: Optional[str] = Field(default=None, description="区域关键词")
    is_active: Optional[str] = Field(default=None, description="是否生效")
    start_time: Optional[datetime] = Field(default=None, description="发布时间开始")
    end_time: Optional[datetime] = Field(default=None, description="发布时间结束")


class WeatherConditionQuery(BaseModel):
    location: Optional[str] = Field(default=None, description="地点关键词")
    weather: Optional[str] = Field(default=None, description="天气状况")
    min_temperature: Optional[float] = Field(default=None, description="最低温度")
    max_temperature: Optional[float] = Field(default=None, description="最高温度")
    start_time: Optional[datetime] = Field(default=None, description="开始时间")
    end_time: Optional[datetime] = Field(default=None, description="结束时间")
