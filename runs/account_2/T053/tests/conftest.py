import os
from collections.abc import AsyncGenerator
from typing import Any

import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import sessionmaker

os.environ["ENV"] = "testing"
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["DEBUG"] = "true"

from app.config import get_settings
from app.database import Base, get_async_db
from app.main import app


@pytest.fixture(scope="session")
def sync_engine():
    engine = create_engine("sqlite:///:memory:", echo=False)
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture(scope="session")
def sync_session_factory(sync_engine):
    return sessionmaker(autocommit=False, autoflush=False, bind=sync_engine)


@pytest_asyncio.fixture(scope="function")
async def async_engine():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture(scope="function")
async def async_session_factory(async_engine):
    return async_sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=async_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )


@pytest_asyncio.fixture(scope="function")
async def db_session(async_session_factory) -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture(scope="function")
async def override_get_db(db_session: AsyncSession) -> AsyncGenerator[None, None]:
    async def _override_get_db():
        yield db_session

    app.dependency_overrides[get_async_db] = _override_get_db
    yield
    app.dependency_overrides.clear()


@pytest.fixture(scope="function")
def client(override_get_db) -> TestClient:
    return TestClient(app)


@pytest.fixture
def sample_rule_data() -> dict[str, Any]:
    return {
        "name": "测试规则",
        "description": "这是一个测试规则",
        "category": "fraud_detection",
        "created_by": "test_user",
    }


@pytest.fixture
def sample_rule_content() -> dict[str, Any]:
    return {
        "type": "score_based",
        "threshold": 50,
        "factors": [
            {
                "name": "高风险地区",
                "weight": 30,
                "conditions": {"region": {"$in": ["CN-HK", "CN-MO"]}},
            },
            {
                "name": "大额交易",
                "weight": 40,
                "conditions": {"amount": {"$gt": 10000}},
            },
        ],
    }


@pytest.fixture
def sample_gray_strategy_data() -> dict[str, Any]:
    return {
        "strategy_type": "percentage",
        "traffic_percentage": 10.0,
        "created_by": "test_user",
    }
