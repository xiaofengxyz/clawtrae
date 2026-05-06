import uuid
from .tasks import allocate_order_task, record_audit_task


def allocate_order(payload: dict) -> dict:
    request_id = payload.get("request_id", str(uuid.uuid4()))
    order_id = payload.get("order_id")
    
    task = allocate_order_task.delay(order_id=order_id, request_id=request_id)
    
    return {
        "status": "queued",
        "task_id": task.id,
        "order_id": order_id,
        "request_id": request_id,
    }


def record_audit(event: str, entity_id: str) -> dict:
    request_id = str(uuid.uuid4())
    
    task = record_audit_task.delay(event=event, entity_id=entity_id, request_id=request_id)
    
    return {
        "event": event,
        "entity_id": entity_id,
        "version": 1,
        "task_id": task.id,
        "request_id": request_id,
    }
