import os
from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

EnvType = Literal["development", "testing", "staging", "production"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    project_name: str = "风控规则服务"
    env: EnvType = "development"
    debug: bool = False

    database_url: str = Field(
        default="sqlite:///./risk_rules.db",
        description="数据库连接URL",
    )
    database_echo: bool = False
    database_pool_size: int = 10
    database_max_overflow: int = 20

    redis_url: str = Field(
        default="redis://localhost:6379/0",
        description="Redis连接URL，用于Celery和缓存",
    )

    celery_broker_url: str | None = None
    celery_result_backend: str | None = None

    api_prefix: str = "/api/v1"

    jwt_secret_key: str | None = None
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    log_level: str = "INFO"

    @model_validator(mode="after")
    def set_celery_urls(self) -> "Settings":
        if self.celery_broker_url is None:
            self.celery_broker_url = self.redis_url
        if self.celery_result_backend is None:
            self.celery_result_backend = self.redis_url
        return self

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.env == "production":
            if self.debug:
                raise ValueError("生产环境不能启用debug模式")
            if self.database_url.startswith("sqlite://"):
                raise ValueError("生产环境不支持SQLite数据库")
            if not self.jwt_secret_key:
                raise ValueError("生产环境必须设置JWT_SECRET_KEY")
        return self


@lru_cache
def get_settings() -> Settings:
    env_file = os.getenv("ENV_FILE", ".env")
    return Settings(_env_file=env_file)  # type: ignore[call-arg]


settings = get_settings()
