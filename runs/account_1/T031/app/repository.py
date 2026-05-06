import uuid
import json
from datetime import datetime
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import and_, func
from .models import (
    TeamConfig, UsageRecord, BillingEstimate, AuditLog, Alert,
    UsageType
)


class TeamConfigRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def create(self, team_id: str, usage_type: UsageType, limit: float, enabled: bool = True) -> TeamConfig:
        config = TeamConfig(
            team_id=team_id,
            usage_type=usage_type.value,
            limit=limit,
            enabled=enabled
        )
        self.db.add(config)
        self.db.commit()
        self.db.refresh(config)
        return config
    
    def get(self, team_id: str, usage_type: UsageType) -> Optional[TeamConfig]:
        return self.db.query(TeamConfig).filter(
            and_(TeamConfig.team_id == team_id, TeamConfig.usage_type == usage_type.value)
        ).first()
    
    def get_by_team(self, team_id: str) -> List[TeamConfig]:
        return self.db.query(TeamConfig).filter(TeamConfig.team_id == team_id).all()
    
    def update(self, team_id: str, usage_type: UsageType, limit: Optional[float] = None, enabled: Optional[bool] = None) -> Optional[TeamConfig]:
        config = self.get(team_id, usage_type)
        if not config:
            return None
        if limit is not None:
            config.limit = limit
        if enabled is not None:
            config.enabled = enabled
        config.updated_at = datetime.utcnow()
        self.db.commit()
        self.db.refresh(config)
        return config


class UsageRecordRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def get_by_idempotency_key(self, key: str) -> Optional[UsageRecord]:
        return self.db.query(UsageRecord).filter(UsageRecord.idempotency_key == key).first()
    
    def create(self, team_id: str, usage_type: UsageType, amount: float, 
               period_start: datetime, period_end: datetime, idempotency_key: str) -> UsageRecord:
        existing = self.get_by_idempotency_key(idempotency_key)
        if existing:
            return existing
        record = UsageRecord(
            id=str(uuid.uuid4()),
            team_id=team_id,
            usage_type=usage_type.value,
            amount=amount,
            period_start=period_start,
            period_end=period_end,
            idempotency_key=idempotency_key
        )
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record
    
    def get_total_usage(self, team_id: str, usage_type: UsageType, 
                        period_start: datetime, period_end: datetime, with_lock: bool = False) -> float:
        query = self.db.query(func.sum(UsageRecord.amount)).filter(
            and_(
                UsageRecord.team_id == team_id,
                UsageRecord.usage_type == usage_type.value,
                UsageRecord.period_start >= period_start,
                UsageRecord.period_end <= period_end
            )
        )
        if with_lock:
            query = query.with_for_update()
        result = query.scalar()
        return float(result or 0.0)


class BillingEstimateRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def create(self, team_id: str, usage_type: UsageType, estimated_amount: float,
               estimated_cost: float, period_start: datetime, period_end: datetime) -> BillingEstimate:
        estimate = BillingEstimate(
            id=str(uuid.uuid4()),
            team_id=team_id,
            usage_type=usage_type.value,
            estimated_amount=estimated_amount,
            estimated_cost=estimated_cost,
            period_start=period_start,
            period_end=period_end
        )
        self.db.add(estimate)
        self.db.commit()
        self.db.refresh(estimate)
        return estimate
    
    def get_latest(self, team_id: str, usage_type: UsageType) -> Optional[BillingEstimate]:
        return self.db.query(BillingEstimate).filter(
            and_(BillingEstimate.team_id == team_id, BillingEstimate.usage_type == usage_type.value)
        ).order_by(BillingEstimate.created_at.desc()).first()


class AuditLogRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def create(self, team_id: str, event_type: str, entity_type: str, entity_id: str,
               old_value: Optional[dict] = None, new_value: Optional[dict] = None,
               created_by: Optional[str] = None) -> AuditLog:
        log = AuditLog(
            id=str(uuid.uuid4()),
            team_id=team_id,
            event_type=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            old_value=json.dumps(old_value) if old_value else None,
            new_value=json.dumps(new_value) if new_value else None,
            created_by=created_by
        )
        self.db.add(log)
        self.db.commit()
        self.db.refresh(log)
        return log
    
    def get_by_team(self, team_id: str, limit: int = 100) -> List[AuditLog]:
        return self.db.query(AuditLog).filter(AuditLog.team_id == team_id).order_by(
            AuditLog.created_at.desc()
        ).limit(limit).all()


class AlertRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def create(self, team_id: str, usage_type: UsageType, alert_type: str, message: str,
               threshold_percent: Optional[float] = None, current_usage: Optional[float] = None,
               limit_value: Optional[float] = None) -> Alert:
        alert = Alert(
            id=str(uuid.uuid4()),
            team_id=team_id,
            usage_type=usage_type.value,
            alert_type=alert_type,
            message=message,
            threshold_percent=threshold_percent,
            current_usage=current_usage,
            limit=limit_value
        )
        self.db.add(alert)
        self.db.commit()
        self.db.refresh(alert)
        return alert
    
    def get_by_team(self, team_id: str, unacknowledged_only: bool = False) -> List[Alert]:
        query = self.db.query(Alert).filter(Alert.team_id == team_id)
        if unacknowledged_only:
            query = query.filter(Alert.acknowledged == False)
        return query.order_by(Alert.created_at.desc()).all()
    
    def acknowledge(self, alert_id: str) -> Optional[Alert]:
        alert = self.db.query(Alert).filter(Alert.id == alert_id).first()
        if alert:
            alert.acknowledged = True
            self.db.commit()
            self.db.refresh(alert)
        return alert
