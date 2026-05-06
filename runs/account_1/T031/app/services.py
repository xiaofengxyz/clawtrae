from datetime import datetime, timedelta
from typing import Dict, Optional, List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import and_
from .models import (
    UsageType, UsageResponse, BillingEstimateResponse, AlertResponse,
    TeamConfigCreate, TeamConfigUpdate, UsageRecordCreate,
    BillingEstimate
)
from .repository import (
    TeamConfigRepository, UsageRecordRepository, BillingEstimateRepository,
    AuditLogRepository, AlertRepository
)


def allocate_order(payload: dict) -> dict:
    return {"status": "queued", **payload}


def record_audit(event: str, entity_id: str) -> dict:
    return {"event": event, "entity_id": entity_id, "version": 1}


USAGE_PRICING = {
    UsageType.API_CALLS: 0.001,
    UsageType.STORAGE: 0.05,
    UsageType.COMPUTE: 0.1,
    UsageType.BANDWIDTH: 0.02
}

ALERT_THRESHOLDS = [80, 90, 100]


class UsageService:
    def __init__(self, db: Session):
        self.db = db
        self.team_config_repo = TeamConfigRepository(db)
        self.usage_repo = UsageRecordRepository(db)
        self.billing_repo = BillingEstimateRepository(db)
        self.audit_repo = AuditLogRepository(db)
        self.alert_repo = AlertRepository(db)
    
    def _get_current_period(self) -> Tuple[datetime, datetime]:
        now = datetime.utcnow()
        period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        next_month = period_start.replace(month=period_start.month % 12 + 1, day=1)
        period_end = next_month - timedelta(microseconds=1)
        return period_start, period_end
    
    def create_team_config(self, create_data: TeamConfigCreate, created_by: Optional[str] = None):
        old_config = self.team_config_repo.get(create_data.team_id, create_data.usage_type)
        old_value = {
            "limit": old_config.limit,
            "enabled": old_config.enabled
        } if old_config else None
        
        if old_config:
            config = self.team_config_repo.update(
                create_data.team_id,
                create_data.usage_type,
                limit=create_data.limit,
                enabled=create_data.enabled
            )
        else:
            config = self.team_config_repo.create(
                create_data.team_id,
                create_data.usage_type,
                create_data.limit,
                create_data.enabled
            )
        
        new_value = {"limit": config.limit, "enabled": config.enabled}
        self.audit_repo.create(
            team_id=create_data.team_id,
            event_type="CONFIG_UPDATED" if old_config else "CONFIG_CREATED",
            entity_type="TeamConfig",
            entity_id=f"{create_data.team_id}:{create_data.usage_type.value}",
            old_value=old_value,
            new_value=new_value,
            created_by=created_by
        )
        
        return config
    
    def update_team_config(self, team_id: str, usage_type: UsageType, update_data: TeamConfigUpdate, created_by: Optional[str] = None):
        old_config = self.team_config_repo.get(team_id, usage_type)
        if not old_config:
            return None
        
        old_value = {"limit": old_config.limit, "enabled": old_config.enabled}
        config = self.team_config_repo.update(
            team_id, usage_type, limit=update_data.limit, enabled=update_data.enabled
        )
        new_value = {"limit": config.limit, "enabled": config.enabled}
        
        self.audit_repo.create(
            team_id=team_id,
            event_type="CONFIG_UPDATED",
            entity_type="TeamConfig",
            entity_id=f"{team_id}:{usage_type.value}",
            old_value=old_value,
            new_value=new_value,
            created_by=created_by
        )
        
        return config
    
    def get_team_config(self, team_id: str, usage_type: UsageType):
        return self.team_config_repo.get(team_id, usage_type)
    
    def get_all_team_configs(self, team_id: str):
        return self.team_config_repo.get_by_team(team_id)
    
    def record_usage(self, record_data: UsageRecordCreate, created_by: Optional[str] = None) -> Tuple[UsageResponse, bool, List[AlertResponse]]:
        existing = self.usage_repo.get_by_idempotency_key(record_data.idempotency_key)
        if existing:
            response = self._build_usage_response(record_data.team_id, record_data.usage_type)
            return response, False, []
        
        period_start, period_end = self._get_current_period()
        usage_type = record_data.usage_type
        team_id = record_data.team_id
        
        try:
            # 使用事务和锁来确保并发安全
            self.db.begin_nested()
            
            config = self.team_config_repo.get(team_id, usage_type)
            if config and config.enabled:
                # 使用 with_for_update 锁来防止并发读取
                current_usage = self.usage_repo.get_total_usage(team_id, usage_type, period_start, period_end, with_lock=True)
                projected_usage = current_usage + record_data.amount
                
                if projected_usage > config.limit:
                    self.db.rollback()
                    raise ValueError(f"Usage would exceed limit. Current: {current_usage}, Limit: {config.limit}")
            
            record = self.usage_repo.create(
                team_id=team_id,
                usage_type=usage_type,
                amount=record_data.amount,
                period_start=record_data.period_start,
                period_end=record_data.period_end,
                idempotency_key=record_data.idempotency_key
            )
            
            self.audit_repo.create(
                team_id=team_id,
                event_type="USAGE_RECORDED",
                entity_type="UsageRecord",
                entity_id=record.id,
                new_value={"amount": record.amount, "usage_type": usage_type.value},
                created_by=created_by
            )
            
            # 用量更新后，按团队清理过期的账单预估缓存
            self._invalidate_billing_cache(team_id, auto_commit=False)
            
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        
        usage_response = self._build_usage_response(team_id, usage_type)
        alerts = self._check_and_create_alerts(team_id, usage_type, usage_response)
        
        return usage_response, True, alerts
    
    def _invalidate_billing_cache(self, team_id: str, auto_commit: bool = True):
        """按团队清理过期的账单预估记录，只保留最新的"""
        for usage_type in UsageType:
            latest = self.billing_repo.get_latest(team_id, usage_type)
            if latest:
                # 删除除了最新记录之外的所有该团队该类型的预估记录
                self.db.query(BillingEstimate).filter(
                    and_(
                        BillingEstimate.team_id == team_id,
                        BillingEstimate.usage_type == usage_type.value,
                        BillingEstimate.id != latest.id
                    )
                ).delete(synchronize_session=False)
        if auto_commit:
            self.db.commit()
    
    def _build_usage_response(self, team_id: str, usage_type: UsageType) -> UsageResponse:
        period_start, period_end = self._get_current_period()
        current_usage = self.usage_repo.get_total_usage(team_id, usage_type, period_start, period_end)
        config = self.team_config_repo.get(team_id, usage_type)
        
        limit = config.limit if config else float('inf')
        usage_percent = (current_usage / limit * 100) if limit != float('inf') else 0
        is_over_limit = current_usage > limit if config else False
        
        return UsageResponse(
            team_id=team_id,
            usage_type=usage_type.value,
            current_usage=current_usage,
            limit=limit,
            usage_percent=usage_percent,
            is_over_limit=is_over_limit
        )
    
    def _check_and_create_alerts(self, team_id: str, usage_type: UsageType, usage_response: UsageResponse) -> List[AlertResponse]:
        alerts = []
        config = self.team_config_repo.get(team_id, usage_type)
        if not config or not config.enabled:
            return alerts
        
        current_percent = usage_response.usage_percent
        
        for threshold in ALERT_THRESHOLDS:
            if current_percent >= threshold:
                unacknowledged = self.alert_repo.get_by_team(team_id, unacknowledged_only=True)
                existing = next((a for a in unacknowledged if a.usage_type == usage_type.value and a.threshold_percent == threshold), None)
                
                if not existing:
                    alert_type = "USAGE_EXCEEDED" if threshold == 100 else f"USAGE_WARNING_{threshold}"
                    message = f"Team {team_id} {usage_type.value} usage is at {current_percent:.1f}% of limit ({usage_response.current_usage}/{config.limit})"
                    if threshold == 100:
                        message = f"ALERT: Team {team_id} {usage_type.value} usage has EXCEEDED limit! Current: {usage_response.current_usage}, Limit: {config.limit}"
                    
                    alert = self.alert_repo.create(
                        team_id=team_id,
                        usage_type=usage_type,
                        alert_type=alert_type,
                        message=message,
                        threshold_percent=float(threshold),
                        current_usage=usage_response.current_usage,
                        limit_value=config.limit
                    )
                    alerts.append(self._build_alert_response(alert))
        
        return alerts
    
    def _build_alert_response(self, alert) -> AlertResponse:
        return AlertResponse(
            id=alert.id,
            team_id=alert.team_id,
            usage_type=alert.usage_type,
            alert_type=alert.alert_type,
            message=alert.message,
            threshold_percent=alert.threshold_percent,
            current_usage=alert.current_usage,
            limit=alert.limit,
            acknowledged=alert.acknowledged,
            created_at=alert.created_at
        )
    
    def get_current_usage(self, team_id: str, usage_type: UsageType) -> UsageResponse:
        return self._build_usage_response(team_id, usage_type)
    
    def get_all_usage(self, team_id: str) -> List[UsageResponse]:
        configs = self.team_config_repo.get_by_team(team_id)
        responses = []
        for config in configs:
            usage_type = UsageType(config.usage_type)
            responses.append(self._build_usage_response(team_id, usage_type))
        return responses
    
    def estimate_billing(self, team_id: str, usage_type: UsageType, use_cache: bool = True) -> BillingEstimateResponse:
        period_start, period_end = self._get_current_period()
        
        # 检查是否有有效的缓存（5分钟内的预估）
        if use_cache:
            latest = self.billing_repo.get_latest(team_id, usage_type)
            if latest:
                cache_age = (datetime.utcnow() - latest.created_at).total_seconds()
                # 缓存有效期为5分钟
                if cache_age < 300:
                    return BillingEstimateResponse(
                        team_id=latest.team_id,
                        usage_type=latest.usage_type,
                        estimated_amount=latest.estimated_amount,
                        estimated_cost=latest.estimated_cost,
                        period_start=latest.period_start,
                        period_end=latest.period_end
                    )
        
        # 没有有效缓存，重新计算
        current_usage = self.usage_repo.get_total_usage(team_id, usage_type, period_start, period_end)
        
        now = datetime.utcnow()
        days_passed = (now - period_start).days + 1
        total_days = (period_end - period_start).days + 1
        
        if days_passed > 0:
            daily_avg = current_usage / days_passed
            estimated_amount = daily_avg * total_days
        else:
            estimated_amount = current_usage
        
        price_per_unit = USAGE_PRICING.get(usage_type, 0.0)
        estimated_cost = estimated_amount * price_per_unit
        
        estimate = self.billing_repo.create(
            team_id=team_id,
            usage_type=usage_type,
            estimated_amount=estimated_amount,
            estimated_cost=estimated_cost,
            period_start=period_start,
            period_end=period_end
        )
        
        # 创建新预估后，清理该团队该类型的旧缓存（除了最新的）
        self._invalidate_billing_cache(team_id)
        
        return BillingEstimateResponse(
            team_id=team_id,
            usage_type=usage_type.value,
            estimated_amount=estimated_amount,
            estimated_cost=estimated_cost,
            period_start=period_start,
            period_end=period_end
        )
    
    def get_all_estimates(self, team_id: str) -> List[BillingEstimateResponse]:
        estimates = []
        for usage_type in UsageType:
            estimate = self.estimate_billing(team_id, usage_type)
            estimates.append(estimate)
        return estimates
    
    def get_alerts(self, team_id: str, unacknowledged_only: bool = False) -> List[AlertResponse]:
        alerts = self.alert_repo.get_by_team(team_id, unacknowledged_only)
        return [self._build_alert_response(a) for a in alerts]
    
    def acknowledge_alert(self, alert_id: str) -> Optional[AlertResponse]:
        alert = self.alert_repo.acknowledge(alert_id)
        if alert:
            return self._build_alert_response(alert)
        return None

