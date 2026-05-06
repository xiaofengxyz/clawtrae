from typing import Tuple
from .models import (
    EventType,
    FulfillmentEvent,
    OrderFulfillmentState,
)


def is_duplicate_event(state: OrderFulfillmentState, event_id: str) -> bool:
    return event_id in state.processed_events


def should_process_event(
    state: OrderFulfillmentState, 
    event: FulfillmentEvent
) -> Tuple[bool, bool]:
    if event.event_type == EventType.ORDER_CREATED:
        return True, False
    
    if state.last_event_timestamp is not None and event.timestamp < state.last_event_timestamp:
        return False, False
    
    if event.sequence is None:
        return True, False
    
    if state.last_sequence is None:
        if event.sequence == 1:
            return True, False
        else:
            return False, True
    
    expected_sequence = state.last_sequence + 1
    
    if event.sequence == expected_sequence:
        return True, False
    elif event.sequence > expected_sequence:
        return False, True
    else:
        return False, False


def generate_idempotency_key(event_id: str, order_id: str) -> str:
    return f"{order_id}:{event_id}"
