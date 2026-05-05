import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def generate_uuid() -> str:
    return str(uuid4())


class Rule(Base):
    __tablename__ = "rules"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=generate_uuid,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(50), default="draft", index=True)
    created_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    updated_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    versions: Mapped[list["RuleVersion"]] = relationship(
        "RuleVersion",
        back_populates="rule",
        order_by="RuleVersion.version.desc()",
        cascade="all, delete-orphan",
    )
    active_gray_strategy: Mapped[Optional["GrayStrategy"]] = relationship(
        "GrayStrategy",
        back_populates="rule",
        uselist=False,
        cascade="all, delete-orphan",
    )


class RuleVersion(Base):
    __tablename__ = "rule_versions"
    __table_args__ = (
        UniqueConstraint("rule_id", "version", name="uq_rule_version"),
        Index("ix_rule_versions_rule_id_created_at", "rule_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=generate_uuid,
    )
    rule_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("rules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    change_log: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="draft", index=True)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    published_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    rolled_back_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    rule: Mapped["Rule"] = relationship("Rule", back_populates="versions")
    hit_audits: Mapped[list["HitAudit"]] = relationship(
        "HitAudit",
        back_populates="rule_version",
        cascade="all, delete-orphan",
    )
    gray_strategy: Mapped[Optional["GrayStrategy"]] = relationship(
        "GrayStrategy",
        back_populates="rule_version",
        uselist=False,
    )

    @staticmethod
    def calculate_hash(content: dict[str, Any]) -> str:
        content_str = json.dumps(content, sort_keys=True, ensure_ascii=False)
        return hashlib.sha256(content_str.encode("utf-8")).hexdigest()


class GrayStrategy(Base):
    __tablename__ = "gray_strategies"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=generate_uuid,
    )
    rule_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("rules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        unique=True,
    )
    rule_version_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("rule_versions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    strategy_type: Mapped[str] = mapped_column(String(50), nullable=False)
    traffic_percentage: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    user_ids: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    user_tags: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    region_codes: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    custom_conditions: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="active", index=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    ended_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    rule: Mapped["Rule"] = relationship("Rule", back_populates="active_gray_strategy")
    rule_version: Mapped["RuleVersion"] = relationship("RuleVersion", back_populates="gray_strategy")


class HitAudit(Base):
    __tablename__ = "hit_audits"
    __table_args__ = (
        Index("ix_hit_audits_rule_version_id_created_at", "rule_version_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=generate_uuid,
    )
    rule_version_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("rule_versions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    request_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    user_tags: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    region_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    request_data: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    hit_result: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    is_hit: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    hit_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    execution_time_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_gray_traffic: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )

    rule_version: Mapped["RuleVersion"] = relationship("RuleVersion", back_populates="hit_audits")


class RollbackAudit(Base):
    __tablename__ = "rollback_audits"
    __table_args__ = (
        Index("ix_rollback_audits_rule_id_created_at", "rule_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=generate_uuid,
    )
    rule_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("rules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    from_version_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("rule_versions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    to_version_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("rule_versions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    from_version: Mapped[int] = mapped_column(Integer, nullable=False)
    to_version: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    rolled_back_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    gray_strategy_ended: Mapped[bool] = mapped_column(Boolean, default=False)
    gray_strategy_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("gray_strategies.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )
