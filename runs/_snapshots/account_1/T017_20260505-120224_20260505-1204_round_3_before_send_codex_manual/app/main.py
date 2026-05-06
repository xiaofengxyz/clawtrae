from datetime import datetime
from typing import Any, Dict
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.exceptions import (
    BaseAPIException,
    OfflineEnvironmentException,
    DataSourceUnavailableException,
    ServiceUnavailableException,
    InvalidParameterException,
    ResourceNotFoundException,
)
from app.db.database import init_db
from app.api import status as status_router
from app.api import traffic as traffic_router
from app.api import bus as bus_router
from app.api import weather as weather_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    lifespan=lifespan,
    description="风控规则服务 - 实时数据模块（含离线环境能力边界处理）",
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(BaseAPIException)
async def base_api_exception_handler(request: Request, exc: BaseAPIException) -> JSONResponse:
    error_response = {
        "code": exc.status_code,
        "message": exc.detail,
        "error_code": exc.error_code,
        "details": {
            "path": str(request.url.path),
            "method": request.method,
            "timestamp": datetime.utcnow().isoformat(),
        },
        "timestamp": datetime.utcnow(),
    }
    
    if isinstance(exc, OfflineEnvironmentException):
        error_response["details"]["environment_status"] = {
            "is_offline": True,
            "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
            "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
            "required_dependencies": [
                "1. 外部网络连接",
                "2. 第三方数据API (地图/公交/气象)",
                "3. 有效的API密钥和订阅权限",
                "4. 配置 REAL_TIME_DATA_ENABLED=True",
                "5. 配置 REAL_TIME_DATA_SOURCE=<API地址>"
            ]
        }
    
    if isinstance(exc, DataSourceUnavailableException):
        error_response["details"]["data_source_status"] = {
            "configured_source": settings.REAL_TIME_DATA_SOURCE,
            "message": "数据源未配置或不可用"
        }
    
    return JSONResponse(
        status_code=exc.status_code,
        content=error_response,
    )


@app.exception_handler(OfflineEnvironmentException)
async def offline_environment_exception_handler(request: Request, exc: OfflineEnvironmentException) -> JSONResponse:
    return await base_api_exception_handler(request, exc)


@app.exception_handler(DataSourceUnavailableException)
async def data_source_unavailable_exception_handler(request: Request, exc: DataSourceUnavailableException) -> JSONResponse:
    return await base_api_exception_handler(request, exc)


@app.exception_handler(ServiceUnavailableException)
async def service_unavailable_exception_handler(request: Request, exc: ServiceUnavailableException) -> JSONResponse:
    return await base_api_exception_handler(request, exc)


@app.exception_handler(InvalidParameterException)
async def invalid_parameter_exception_handler(request: Request, exc: InvalidParameterException) -> JSONResponse:
    return await base_api_exception_handler(request, exc)


@app.exception_handler(ResourceNotFoundException)
async def resource_not_found_exception_handler(request: Request, exc: ResourceNotFoundException) -> JSONResponse:
    return await base_api_exception_handler(request, exc)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "code": status.HTTP_422_UNPROCESSABLE_ENTITY,
            "message": "请求参数验证失败",
            "error_code": "VALIDATION_ERROR",
            "details": {
                "errors": exc.errors(),
                "path": str(request.url.path),
                "method": request.method,
                "timestamp": datetime.utcnow().isoformat(),
            },
            "timestamp": datetime.utcnow(),
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "code": status.HTTP_500_INTERNAL_SERVER_ERROR,
            "message": "服务器内部错误",
            "error_code": "INTERNAL_ERROR",
            "details": {
                "path": str(request.url.path),
                "method": request.method,
                "timestamp": datetime.utcnow().isoformat(),
            },
            "timestamp": datetime.utcnow(),
        },
    )


@app.get("/health")
async def health():
    return {
        "ok": True,
        "service": settings.APP_NAME,
        "timestamp": datetime.utcnow().isoformat(),
        "environment": {
            "is_offline": not settings.REAL_TIME_DATA_ENABLED,
            "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
            "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
        }
    }


app.include_router(status_router.router, prefix="/api/v1")
app.include_router(traffic_router.router, prefix="/api/v1")
app.include_router(bus_router.router, prefix="/api/v1")
app.include_router(weather_router.router, prefix="/api/v1")
