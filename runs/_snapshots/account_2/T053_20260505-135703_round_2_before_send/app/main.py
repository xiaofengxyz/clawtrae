from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import close_db, init_db
from app.exceptions import (
    RiskRuleException,
    general_exception_handler,
    http_exception_handler,
    risk_rule_exception_handler,
)
from app.routers import audit_router, gray_router, rollback_router, rule_router, version_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield
    await close_db()


app = FastAPI(
    title=settings.project_name,
    description="风控规则服务 - 支持规则版本管理、灰度发布、命中审计和回滚",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(RiskRuleException, risk_rule_exception_handler)
app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(Exception, general_exception_handler)


@app.get("/health")
async def health() -> dict[str, bool]:
    return {"ok": True}


@app.get("/ready")
async def ready() -> dict[str, str]:
    return {"status": "ready", "env": settings.env}


api_prefix = settings.api_prefix

app.include_router(rule_router, prefix=api_prefix)
app.include_router(version_router, prefix=api_prefix)
app.include_router(gray_router, prefix=api_prefix)
app.include_router(audit_router, prefix=api_prefix)
app.include_router(rollback_router, prefix=api_prefix)
