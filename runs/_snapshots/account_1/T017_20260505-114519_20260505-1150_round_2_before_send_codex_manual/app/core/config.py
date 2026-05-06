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
    
    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
