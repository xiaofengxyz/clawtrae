from fastapi import FastAPI, Header, HTTPException, Depends
from sqlalchemy.orm import Session
from typing import Optional

from .services import allocate_order, record_audit
from .database import get_db, init_db
from .models import DeadLetterTask

app = FastAPI(title="MeridianOps Core API")


@app.on_event("startup")
async def startup_event():
    init_db()


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/orders/{order_id}/allocate")
async def allocate(order_id: str, x_request_id: Optional[str] = Header(None)):
    return allocate_order({"order_id": order_id, "request_id": x_request_id})


@app.get("/deadletters")
async def list_deadletters(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    deadletters = db.query(DeadLetterTask).offset(skip).limit(limit).all()
    return deadletters


@app.get("/deadletters/{task_id}")
async def get_deadletter(task_id: str, db: Session = Depends(get_db)):
    deadletter = db.query(DeadLetterTask).filter(DeadLetterTask.id == task_id).first()
    if not deadletter:
        raise HTTPException(status_code=404, detail="Deadletter not found")
    return deadletter
