from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List, Optional

from .services import allocate_order, UsageService
from .database import get_db, init_db
from .models import (
    UsageType, TeamConfigCreate, TeamConfigUpdate, UsageRecordCreate,
    UsageResponse, BillingEstimateResponse, AlertResponse
)

app = FastAPI(title="MeridianOps Core API")


@app.on_event("startup")
def startup_event():
    init_db()


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/orders/{order_id}/allocate")
async def allocate(order_id: str):
    return allocate_order({"order_id": order_id})


@app.post("/teams/{team_id}/configs", response_model=dict)
async def create_team_config(
    team_id: str,
    config: TeamConfigCreate,
    db: Session = Depends(get_db),
    created_by: Optional[str] = Query(None)
):
    if config.team_id != team_id:
        raise HTTPException(status_code=400, detail="team_id in path and body must match")
    
    service = UsageService(db)
    try:
        result = service.create_team_config(config, created_by)
        return {
            "team_id": result.team_id,
            "usage_type": result.usage_type,
            "limit": result.limit,
            "enabled": result.enabled,
            "created_at": result.created_at,
            "updated_at": result.updated_at
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.put("/teams/{team_id}/configs/{usage_type}", response_model=dict)
async def update_team_config(
    team_id: str,
    usage_type: UsageType,
    config: TeamConfigUpdate,
    db: Session = Depends(get_db),
    created_by: Optional[str] = Query(None)
):
    service = UsageService(db)
    result = service.update_team_config(team_id, usage_type, config, created_by)
    if not result:
        raise HTTPException(status_code=404, detail="Config not found")
    return {
        "team_id": result.team_id,
        "usage_type": result.usage_type,
        "limit": result.limit,
        "enabled": result.enabled,
        "created_at": result.created_at,
        "updated_at": result.updated_at
    }


@app.get("/teams/{team_id}/configs", response_model=List[dict])
async def get_team_configs(
    team_id: str,
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    configs = service.get_all_team_configs(team_id)
    return [{
        "team_id": c.team_id,
        "usage_type": c.usage_type,
        "limit": c.limit,
        "enabled": c.enabled,
        "created_at": c.created_at,
        "updated_at": c.updated_at
    } for c in configs]


@app.get("/teams/{team_id}/configs/{usage_type}", response_model=dict)
async def get_team_config(
    team_id: str,
    usage_type: UsageType,
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    config = service.get_team_config(team_id, usage_type)
    if not config:
        raise HTTPException(status_code=404, detail="Config not found")
    return {
        "team_id": config.team_id,
        "usage_type": config.usage_type,
        "limit": config.limit,
        "enabled": config.enabled,
        "created_at": config.created_at,
        "updated_at": config.updated_at
    }


@app.post("/teams/{team_id}/usage", response_model=dict)
async def record_usage(
    team_id: str,
    record: UsageRecordCreate,
    db: Session = Depends(get_db),
    created_by: Optional[str] = Query(None)
):
    if record.team_id != team_id:
        raise HTTPException(status_code=400, detail="team_id in path and body must match")
    
    service = UsageService(db)
    try:
        usage_response, is_new, alerts = service.record_usage(record, created_by)
        return {
            "usage": usage_response,
            "is_new": is_new,
            "alerts": alerts
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail="Internal server error")


@app.get("/teams/{team_id}/usage", response_model=List[UsageResponse])
async def get_all_usage(
    team_id: str,
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    return service.get_all_usage(team_id)


@app.get("/teams/{team_id}/usage/{usage_type}", response_model=UsageResponse)
async def get_usage(
    team_id: str,
    usage_type: UsageType,
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    return service.get_current_usage(team_id, usage_type)


@app.get("/teams/{team_id}/billing/estimate", response_model=List[BillingEstimateResponse])
async def get_billing_estimate(
    team_id: str,
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    return service.get_all_estimates(team_id)


@app.get("/teams/{team_id}/billing/estimate/{usage_type}", response_model=BillingEstimateResponse)
async def get_billing_estimate_by_type(
    team_id: str,
    usage_type: UsageType,
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    return service.estimate_billing(team_id, usage_type)


@app.get("/teams/{team_id}/alerts", response_model=List[AlertResponse])
async def get_alerts(
    team_id: str,
    unacknowledged_only: bool = Query(False),
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    return service.get_alerts(team_id, unacknowledged_only)


@app.post("/teams/{team_id}/alerts/{alert_id}/acknowledge", response_model=AlertResponse)
async def acknowledge_alert(
    team_id: str,
    alert_id: str,
    db: Session = Depends(get_db)
):
    service = UsageService(db)
    alert = service.acknowledge_alert(alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.team_id != team_id:
        raise HTTPException(status_code=403, detail="Alert does not belong to this team")
    return alert

