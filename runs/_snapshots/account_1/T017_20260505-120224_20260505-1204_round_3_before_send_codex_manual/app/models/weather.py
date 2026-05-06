from sqlalchemy import Column, String, Integer, Float, DateTime, Text
from app.models.base import BaseModel


class WeatherAlert(BaseModel):
    alert_id = Column(String(100), unique=True, index=True, comment="预警ID")
    alert_type = Column(String(100), nullable=False, index=True, comment="预警类型: 暴雨/台风/高温/寒潮/雷电等")
    alert_level = Column(String(50), nullable=False, comment="预警级别: 蓝色/黄色/橙色/红色")
    
    location = Column(String(255), nullable=False, index=True, comment="预警发布区域")
    latitude = Column(Float, comment="纬度")
    longitude = Column(Float, comment="经度")
    
    title = Column(String(500), nullable=False, comment="预警标题")
    content = Column(Text, nullable=False, comment="预警详细内容")
    instructions = Column(Text, comment="防御指南")
    
    issue_time = Column(DateTime, nullable=False, comment="发布时间")
    valid_from = Column(DateTime, nullable=False, comment="生效开始时间")
    valid_to = Column(DateTime, comment="生效结束时间")
    
    is_active = Column(String(10), default="是", index=True, comment="是否生效: 是/否")
    cancel_time = Column(DateTime, comment="解除时间")
    
    source = Column(String(100), comment="数据来源")
    raw_data = Column(Text, comment="原始数据JSON")
    
    data_timestamp = Column(DateTime, nullable=False, comment="数据采集时间")
    
    def __repr__(self):
        return f"<WeatherAlert(id={self.id}, type='{self.alert_type}', level='{self.alert_level}', location='{self.location}')>"


class WeatherCondition(BaseModel):
    location = Column(String(255), nullable=False, index=True, comment="地点")
    latitude = Column(Float, comment="纬度")
    longitude = Column(Float, comment="经度")
    
    weather = Column(String(100), nullable=False, comment="天气状况: 晴/多云/阴/雨/雪等")
    temperature = Column(Float, nullable=False, comment="当前温度 (摄氏度)")
    feels_like = Column(Float, comment="体感温度 (摄氏度)")
    humidity = Column(Integer, comment="相对湿度 (%)")
    
    wind_direction = Column(String(50), comment="风向")
    wind_speed = Column(Float, comment="风速 (m/s)")
    wind_level = Column(String(20), comment="风力等级")
    
    visibility = Column(Float, comment="能见度 (公里)")
    pressure = Column(Integer, comment="气压 (hPa)")
    uv_index = Column(Integer, comment="紫外线指数")
    
    precipitation = Column(Float, comment="降水量 (mm)")
    precipitation_probability = Column(Integer, comment="降水概率 (%)")
    
    source = Column(String(100), comment="数据来源")
    raw_data = Column(Text, comment="原始数据JSON")
    
    data_timestamp = Column(DateTime, nullable=False, comment="数据采集时间")
    
    def __repr__(self):
        return f"<WeatherCondition(id={self.id}, location='{self.location}', weather='{self.weather}', temp={self.temperature}°C)>"
