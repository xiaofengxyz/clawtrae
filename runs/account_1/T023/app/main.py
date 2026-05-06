from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from typing import Optional

from .services import allocate_order, rollback_allocation, generate_idempotency_key


app = FastAPI(title="MeridianOps Core API")


class AllocateRequest(BaseModel):
    sku: Optional[str] = None
    quantity: Optional[int] = None
    idempotency_key: Optional[str] = None


class RollbackRequest(BaseModel):
    idempotency_key: str
    sku: Optional[str] = None


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/orders/{order_id}/allocate")
async def allocate(
    order_id: str,
    request: Optional[AllocateRequest] = None,
    x_idempotency_key: Optional[str] = Header(None)
):
    payload = {"order_id": order_id}
    
    if request:
        if request.sku:
            payload["sku"] = request.sku
        if request.quantity:
            payload["quantity"] = request.quantity
        if request.idempotency_key:
            payload["idempotency_key"] = request.idempotency_key
    
    if x_idempotency_key and "idempotency_key" not in payload:
        payload["idempotency_key"] = x_idempotency_key
    
    result = allocate_order(payload)
    
    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result["error"])
    
    return result


@app.post("/orders/{order_id}/rollback")
async def rollback(
    order_id: str,
    request: RollbackRequest
):
    payload = {
        "order_id": order_id,
        "idempotency_key": request.idempotency_key
    }
    
    if request.sku:
        payload["sku"] = request.sku
    
    result = rollback_allocation(payload)
    
    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result["error"])
    
    return result
