from collections.abc import AsyncGenerator, Generator
from contextlib import contextmanager
from typing import Any

from sqlalchemy import create_engine, event, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


def is_sqlite(url: str) -> bool:
    return url.startswith("sqlite")


def _has_driver_prefix(url: str) -> bool:
    return "+" in url.split("://")[0] if "://" in url else False


def _get_async_url(url: str) -> str:
    if is_sqlite(url):
        if url.startswith("sqlite+aiosqlite://"):
            return url
        if url == "sqlite:///:memory:":
            return "sqlite+aiosqlite:///:memory:"
        return url.replace("sqlite://", "sqlite+aiosqlite://")

    if url.startswith("postgresql+asyncpg://"):
        return url
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+asyncpg://")
    if url.startswith("postgresql+psycopg2://"):
        return url.replace("postgresql+psycopg2://", "postgresql+asyncpg://")

    return url


def _get_sync_url(url: str) -> str:
    if url.startswith("sqlite+aiosqlite://"):
        if url == "sqlite+aiosqlite:///:memory:":
            return "sqlite:///:memory:"
        return url.replace("sqlite+aiosqlite://", "sqlite://")

    if url.startswith("postgresql+asyncpg://"):
        return url.replace("postgresql+asyncpg://", "postgresql://")

    if url.startswith("sqlite://"):
        return url

    if url.startswith("postgresql://"):
        return url

    return url


sync_database_url = _get_sync_url(settings.database_url)
async_database_url = _get_async_url(settings.database_url)

sync_engine_kwargs = {
    "echo": settings.database_echo,
    "pool_pre_ping": True,
}

if not is_sqlite(sync_database_url):
    sync_engine_kwargs["pool_size"] = settings.database_pool_size
    sync_engine_kwargs["max_overflow"] = settings.database_max_overflow

sync_engine = create_engine(sync_database_url, **sync_engine_kwargs)

async_engine_kwargs = {
    "echo": settings.database_echo,
    "pool_pre_ping": True,
}

if not is_sqlite(async_database_url):
    async_engine_kwargs["pool_size"] = settings.database_pool_size
    async_engine_kwargs["max_overflow"] = settings.database_max_overflow

async_engine = create_async_engine(async_database_url, **async_engine_kwargs)

SyncSessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=sync_engine,
)

AsyncSessionLocal = async_sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


@event.listens_for(Session, "before_flush")
def before_flush(session: Session, _flush_context: Any, _instances: Any) -> None:
    pass


def get_sync_db() -> Generator[Session, None, None]:
    db = SyncSessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def get_sync_db_context() -> Generator[Session, None, None]:
    yield from get_sync_db()


async def get_async_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def init_db() -> None:
    if is_sqlite(async_database_url):
        async with async_engine.begin() as conn:
            await conn.execute(text("PRAGMA journal_mode=WAL"))
            await conn.execute(text("PRAGMA synchronous=NORMAL"))
            await conn.execute(text("PRAGMA foreign_keys=ON"))

    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def close_db() -> None:
    await async_engine.dispose()
