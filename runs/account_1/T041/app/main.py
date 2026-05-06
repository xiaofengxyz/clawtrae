from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .services import (
    allocate_order,
    create_reservation,
    release_reservation,
    get_reservation,
    get_capacity_status,
    init_capacity,
    init_carrier_quota
)

app = FastAPI(title="MeridianOps Core API")


class ReservationRequest(BaseModel):
    warehouse_id: str
    timeslot: str
    carrier_id: str
    quantity: int


class CapacityInitRequest(BaseModel):
    capacity: int


class CarrierQuotaInitRequest(BaseModel):
    quota: int


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/orders/{order_id}/allocate")
async def allocate(order_id: str):
    return allocate_order({"order_id": order_id})


@app.post("/orders/{order_id}/reserve")
async def reserve_capacity(order_id: str, request: ReservationRequest):
    result = create_reservation(
        order_id=order_id,
        warehouse_id=request.warehouse_id,
        timeslot=request.timeslot,
        carrier_id=request.carrier_id,
        quantity=request.quantity
    )
    if "error" in result:
        raise HTTPException(status_code=400, detail=result)
    return result


@app.delete("/orders/{order_id}/reserve")
async def release_capacity(order_id: str):
    result = release_reservation(order_id)
    if "error" in result:
        raise HTTPException(status_code=400, detail=result)
    return result


@app.get("/orders/{order_id}/reserve")
async def get_order_reservation(order_id: str):
    reservation = get_reservation(order_id)
    if not reservation:
        raise HTTPException(status_code=404, detail={"error": "Reservation not found", "code": "RESERVATION_NOT_FOUND"})
    return {"reservation": reservation}


@app.get("/capacity/{warehouse_id}/carrier/{carrier_id}")
async def capacity_status(warehouse_id: str, carrier_id: str):
    return get_capacity_status(warehouse_id, carrier_id)


@app.post("/warehouses/{warehouse_id}/capacity")
async def setup_warehouse_capacity(warehouse_id: str, request: CapacityInitRequest):
    init_capacity(warehouse_id, request.capacity)
    return {"warehouse_id": warehouse_id, "capacity": request.capacity}


@app.post("/carriers/{carrier_id}/quota")
async def setup_carrier_quota(carrier_id: str, request: CarrierQuotaInitRequest):
    init_carrier_quota(carrier_id, request.quota)
    return {"carrier_id": carrier_id, "quota": request.quota}
