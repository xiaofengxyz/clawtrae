from datetime import datetime
from enum import Enum as PyEnum
from typing import Optional

from sqlalchemy import Column, DateTime, Enum, Float, ForeignKey, Integer, String, Text, create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship, sessionmaker

Base = declarative_base()


class RuleStatus(str, PyEnum):
    DRAFT = "draft"
    PUBLISHED = "published"
    DEPRECATED = "deprecated"


class AuditAction(str, PyEnum):
    CREATE = "create"
    PUBLISH = "publish"
    ROLLBACK = "rollback"
    DEPRECATE = "deprecate"


class RuleVersion(Base):
    __tablename__ = "rule_versions"

    id = Column(Integer, primary_key=True, index=True)
    rule_name = Column(String(255), nullable=False, index=True)
    version = Column(String(50), nullable=False)
    content = Column(Text, nullable=False)
    status = Column(Enum(RuleStatus), default=RuleStatus.DRAFT, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    gray_strategies = relationship("GrayStrategy", back_populates="rule_version")
    hit_records = relationship("HitRecord", back_populates="rule_version")
    audit_records = relationship("AuditRecord", back_populates="rule_version")


class GrayStrategy(Base):
    __tablename__ = "gray_strategies"

    id = Column(Integer, primary_key=True, index=True)
    rule_version_id = Column(Integer, ForeignKey("rule_versions.id"), nullable=False)
    gray_ratio = Column(Float, default=0.0, nullable=False)
    is_active = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    rule_version = relationship("RuleVersion", back_populates="gray_strategies")


class HitRecord(Base):
    __tablename__ = "hit_records"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(String(100), nullable=False, index=True)
    rule_version_id = Column(Integer, ForeignKey("rule_versions.id"), nullable=False)
    is_new_version = Column(Integer, default=0, nullable=False)
    hit_result = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    rule_version = relationship("RuleVersion", back_populates="hit_records")


class AuditRecord(Base):
    __tablename__ = "audit_records"

    id = Column(Integer, primary_key=True, index=True)
    rule_version_id = Column(Integer, ForeignKey("rule_versions.id"), nullable=False)
    action = Column(Enum(AuditAction), nullable=False)
    operator = Column(String(100), default="system")
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    rule_version = relationship("RuleVersion", back_populates="audit_records")


DATABASE_URL = "sqlite:///./test.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def init_db():
    Base.metadata.create_all(bind=engine)
