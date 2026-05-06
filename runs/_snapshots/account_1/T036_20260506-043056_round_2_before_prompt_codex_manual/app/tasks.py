import uuid
import time
from .celery_app import base_task


@base_task(error_type="transient", queue="orders")
def allocate_order_task(order_id: str, request_id: str = None, **kwargs):
    if not request_id:
        request_id = str(uuid.uuid4())
    
    time.sleep(0.1)
    
    return {"status": "processed", "order_id": order_id, "request_id": request_id}


@base_task(error_type="transient", queue="audit")
def record_audit_task(event: str, entity_id: str, request_id: str = None, **kwargs):
    if not request_id:
        request_id = str(uuid.uuid4())
    
    time.sleep(0.1)
    
    return {"event": event, "entity_id": entity_id, "version": 1, "request_id": request_id}


@base_task(error_type="transient", queue="orders", max_retries=3, retry_delay=5)
def allocate_order_failure_test(order_id: str, request_id: str = None, **kwargs):
    raise ConnectionError("Simulated connection error - should retry")


@base_task(error_type="business", queue="orders", max_retries=1)
def allocate_order_business_test(order_id: str, request_id: str = None, **kwargs):
    raise ValueError("Invalid order - business error, one retry max")


@base_task(error_type="fatal", queue="orders")
def allocate_order_fatal_test(order_id: str, request_id: str = None, **kwargs):
    raise TypeError("Fatal error - no retry, direct to deadletter")
