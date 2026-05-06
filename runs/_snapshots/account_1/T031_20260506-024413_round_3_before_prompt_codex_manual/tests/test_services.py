import pytest
from datetime import datetime, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import Base, UsageType, TeamConfigCreate, TeamConfigUpdate, UsageRecordCreate
from app.services import allocate_order, record_audit, UsageService

SQLALCHEMY_DATABASE_URL = "sqlite:///./test.db"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="function")
def db():
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


def test_allocate_order_default_state():
    assert allocate_order({"order_id": "O-1"})["status"] == "queued"


def test_record_audit_version():
    assert record_audit("created", "O-1")["version"] == 1


def test_create_team_config(db):
    service = UsageService(db)
    create_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=1000.0,
        enabled=True
    )
    
    config = service.create_team_config(create_data)
    assert config.team_id == "team-1"
    assert config.usage_type == "api_calls"
    assert config.limit == 1000.0
    assert config.enabled is True


def test_update_team_config(db):
    service = UsageService(db)
    create_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=1000.0,
        enabled=True
    )
    service.create_team_config(create_data)
    
    update_data = TeamConfigUpdate(limit=2000.0, enabled=False)
    updated = service.update_team_config("team-1", UsageType.API_CALLS, update_data)
    
    assert updated.limit == 2000.0
    assert updated.enabled is False


def test_record_usage_under_limit(db):
    service = UsageService(db)
    config_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=1000.0,
        enabled=True
    )
    service.create_team_config(config_data)
    
    now = datetime.utcnow()
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = period_start.replace(month=period_start.month % 12 + 1, day=1)
    period_end = next_month - timedelta(microseconds=1)
    
    record_data = UsageRecordCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        amount=500.0,
        period_start=period_start,
        period_end=period_end,
        idempotency_key="test-1"
    )
    
    usage, is_new, alerts = service.record_usage(record_data)
    assert is_new is True
    assert usage.current_usage == 500.0
    assert usage.is_over_limit is False


def test_record_usage_over_limit(db):
    service = UsageService(db)
    config_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=400.0,
        enabled=True
    )
    service.create_team_config(config_data)
    
    now = datetime.utcnow()
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = period_start.replace(month=period_start.month % 12 + 1, day=1)
    period_end = next_month - timedelta(microseconds=1)
    
    record_data1 = UsageRecordCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        amount=300.0,
        period_start=period_start,
        period_end=period_end,
        idempotency_key="test-1"
    )
    service.record_usage(record_data1)
    
    record_data2 = UsageRecordCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        amount=200.0,
        period_start=period_start,
        period_end=period_end,
        idempotency_key="test-2"
    )
    
    with pytest.raises(ValueError) as excinfo:
        service.record_usage(record_data2)
    assert "Usage would exceed limit" in str(excinfo.value)


def test_idempotent_usage_record(db):
    service = UsageService(db)
    config_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=1000.0,
        enabled=True
    )
    service.create_team_config(config_data)
    
    now = datetime.utcnow()
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = period_start.replace(month=period_start.month % 12 + 1, day=1)
    period_end = next_month - timedelta(microseconds=1)
    
    record_data = UsageRecordCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        amount=500.0,
        period_start=period_start,
        period_end=period_end,
        idempotency_key="test-idempotent"
    )
    
    usage1, is_new1, _ = service.record_usage(record_data)
    usage2, is_new2, _ = service.record_usage(record_data)
    
    assert is_new1 is True
    assert is_new2 is False
    assert usage1.current_usage == usage2.current_usage


def test_alert_creation_at_threshold(db):
    service = UsageService(db)
    config_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=1000.0,
        enabled=True
    )
    service.create_team_config(config_data)
    
    now = datetime.utcnow()
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = period_start.replace(month=period_start.month % 12 + 1, day=1)
    period_end = next_month - timedelta(microseconds=1)
    
    record_data = UsageRecordCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        amount=850.0,
        period_start=period_start,
        period_end=period_end,
        idempotency_key="test-alert"
    )
    
    _, _, alerts = service.record_usage(record_data)
    
    assert len(alerts) >= 1
    assert any(a.threshold_percent == 80 for a in alerts)


def test_acknowledge_alert(db):
    service = UsageService(db)
    config_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=1000.0,
        enabled=True
    )
    service.create_team_config(config_data)
    
    now = datetime.utcnow()
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = period_start.replace(month=period_start.month % 12 + 1, day=1)
    period_end = next_month - timedelta(microseconds=1)
    
    record_data = UsageRecordCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        amount=850.0,
        period_start=period_start,
        period_end=period_end,
        idempotency_key="test-ack"
    )
    
    _, _, alerts = service.record_usage(record_data)
    alert_id = alerts[0].id
    
    acknowledged = service.acknowledge_alert(alert_id)
    assert acknowledged.acknowledged is True


def test_billing_estimate(db):
    service = UsageService(db)
    config_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=10000.0,
        enabled=True
    )
    service.create_team_config(config_data)
    
    now = datetime.utcnow()
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = period_start.replace(month=period_start.month % 12 + 1, day=1)
    period_end = next_month - timedelta(microseconds=1)
    
    record_data = UsageRecordCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        amount=1000.0,
        period_start=period_start,
        period_end=period_end,
        idempotency_key="test-billing"
    )
    service.record_usage(record_data)
    
    estimate = service.estimate_billing("team-1", UsageType.API_CALLS)
    
    assert estimate.team_id == "team-1"
    assert estimate.estimated_amount >= 1000.0
    assert estimate.estimated_cost >= 0.0


def test_get_all_usage(db):
    service = UsageService(db)
    for usage_type in UsageType:
        config_data = TeamConfigCreate(
            team_id="team-1",
            usage_type=usage_type,
            limit=1000.0,
            enabled=True
        )
        service.create_team_config(config_data)
    
    usage_list = service.get_all_usage("team-1")
    assert len(usage_list) == len(UsageType)


def test_get_current_usage(db):
    service = UsageService(db)
    config_data = TeamConfigCreate(
        team_id="team-1",
        usage_type=UsageType.API_CALLS,
        limit=1000.0,
        enabled=True
    )
    service.create_team_config(config_data)
    
    usage = service.get_current_usage("team-1", UsageType.API_CALLS)
    assert usage.team_id == "team-1"
    assert usage.usage_type == "api_calls"

