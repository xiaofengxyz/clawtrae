import uuid
from datetime import datetime
from typing import Dict, Any
from .models import (
    FulfillmentStatus,
    EventSource,
    EventType,
    FulfillmentEvent,
    StatusTransition,
    OrderFulfillmentState,
)


def record_audit(event: str, entity_id: str) -> Dict[str, Any]:
    return {"event": event, "entity_id": entity_id, "version": 1}


def create_status_transition(
    order_id: str,
    event_id: str,
    from_status: FulfillmentStatus,
    to_status: FulfillmentStatus,
    event_source: EventSource,
    event_type: EventType,
    payload: dict
) -> StatusTransition:
    return StatusTransition(
        transition_id=str(uuid.uuid4()),
        order_id=order_id,
        event_id=event_id,
        from_status=from_status,
        to_status=to_status,
        event_source=event_source,
        event_type=event_type,
        payload=payload,
        timestamp=datetime.now()
    )
