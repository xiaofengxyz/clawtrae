from fastapi import FastAPI

from .services import allocate_order

app = FastAPI(title="MeridianOps Core API")


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/orders/{order_id}/allocate")
async def allocate(order_id: str):
    return allocate_order({"order_id": order_id})
