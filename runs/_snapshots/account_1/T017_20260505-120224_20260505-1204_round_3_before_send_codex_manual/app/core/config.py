from typing import Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "风控规则服务 - 实时数据模块"
    DEBUG: bool = False
    
    DATABASE_URL: str = "sqlite:///./risk_control.db"
    
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/0"
    
    REAL_TIME_DATA_ENABLED: bool = False
    REAL_TIME_DATA_SOURCE: Optional[str] = None
    
    HTTP_CLIENT_TIMEOUT: int = 30
    HTTP_CLIENT_MAX_RETRIES: int = 3
    HTTP_CLIENT_RETRY_BACKOFF_FACTOR: float = 0.5
    
    TRAFFIC_API_URL: Optional[str] = None
    TRAFFIC_API_KEY: Optional[str] = None
    TRAFFIC_API_TIMEOUT: int = 10
    
    BUS_API_URL: Optional[str] = None
    BUS_API_KEY: Optional[str] = None
    BUS_API_TIMEOUT: int = 10
    
    WEATHER_API_URL: Optional[str] = None
    WEATHER_API_KEY: Optional[str] = None
    WEATHER_API_TIMEOUT: int = 10
    
    class Config:
        env_file = ".env"
        case_sensitive = True
    
    def is_traffic_service_available(self) -> bool:
        return (
            self.REAL_TIME_DATA_ENABLED
            and self.TRAFFIC_API_URL is not None
            and self.TRAFFIC_API_KEY is not None
        )
    
    def is_bus_service_available(self) -> bool:
        return (
            self.REAL_TIME_DATA_ENABLED
            and self.BUS_API_URL is not None
            and self.BUS_API_KEY is not None
        )
    
    def is_weather_service_available(self) -> bool:
        return (
            self.REAL_TIME_DATA_ENABLED
            and self.WEATHER_API_URL is not None
            and self.WEATHER_API_KEY is not None
        )


settings = Settings()
