from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field
from sqlalchemy import Column, String, Float, Integer, DateTime, Boolean, Text
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()


class UsageType(str, Enum):
    API_CALLS = "api_calls"
    STORAGE = "storage"
    COMPUTE = "compute"
    BANDWIDTH = "bandwidth"


class TeamConfig(Base):
    __tablename__ = "team_configs"
    
    team_id = Column(String, primary_key=True, index=True)
    usage_type = Column(String, primary_key=True, index=True)
    limit = Column(Float, nullable=False)
    enabled = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UsageRecord(Base):
    __tablename__ = "usage_records"
    
    id = Column(String, primary_key=True)
    team_id = Column(String, nullable=False, index=True)
    usage_type = Column(String, nullable=False, index=True)
    amount = Column(Float, nullable=False)
    period_start = Column(DateTime, nullable=False, index=True)
    period_end = Column(DateTime, nullable=False, index=True)
    idempotency_key = Column(String, unique=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class BillingEstimate(Base):
    __tablename__ = "billing_estimates"
    
    id = Column(String, primary_key=True)
    team_id = Column(String, nullable=False, index=True)
    usage_type = Column(String, nullable=False, index=True)
    estimated_amount = Column(Float, nullable=False)
    estimated_cost = Column(Float, nullable=False)
    period_start = Column(DateTime, nullable=False, index=True)
    period_end = Column(DateTime, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    
    id = Column(String, primary_key=True)
    team_id = Column(String, nullable=False, index=True)
    event_type = Column(String, nullable=False, index=True)
    entity_type = Column(String, nullable=False)
    entity_id = Column(String, nullable=False)
    old_value = Column(Text)
    new_value = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    created_by = Column(String)


class Alert(Base):
    __tablename__ = "alerts"
    
    id = Column(String, primary_key=True)
    team_id = Column(String, nullable=False, index=True)
    usage_type = Column(String, nullable=False, index=True)
    alert_type = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    threshold_percent = Column(Float)
    current_usage = Column(Float)
    limit = Column(Float)
    acknowledged = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class TeamConfigCreate(BaseModel):
    team_id: str = Field(..., min_length=1)
    usage_type: UsageType
    limit: float = Field(..., gt=0)
    enabled: bool = True


class TeamConfigUpdate(BaseModel):
    limit: Optional[float] = Field(None, gt=0)
    enabled: Optional[bool] = None


class UsageRecordCreate(BaseModel):
    team_id: str = Field(..., min_length=1)
    usage_type: UsageType
    amount: float = Field(..., gt=0)
    period_start: datetime
    period_end: datetime
    idempotency_key: str = Field(..., min_length=1)


class UsageResponse(BaseModel):
    team_id: str
    usage_type: str
    current_usage: float
    limit: float
    usage_percent: float
    is_over_limit: bool


class BillingEstimateResponse(BaseModel):
    team_id: str
    usage_type: str
    estimated_amount: float
    estimated_cost: float
    period_start: datetime
    period_end: datetime


class AlertResponse(BaseModel):
    id: str
    team_id: str
    usage_type: str
    alert_type: str
    message: str
    threshold_percent: Optional[float]
    current_usage: Optional[float]
    limit: Optional[float]
    acknowledged: bool
    created_at: datetime
