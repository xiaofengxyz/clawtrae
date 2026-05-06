from datetime import datetime
from typing import Dict, Optional, List, Tuple
from .models import (
    FulfillmentStatus,
    EventSource,
    EventType,
    FulfillmentEvent,
    StatusTransition,
    OrderFulfillmentState,
    ErrorCode,
    ErrorResponse,
    EventProcessingResult,
)
from .transitions import (
    TRANSITION_RULES,
    get_next_state,
)
from .security import (
    WEBHOOK_SECRETS,
    generate_signature,
    verify_signature,
)
from .audit import (
    record_audit,
    create_status_transition,
)
from .idempotency import (
    is_duplicate_event,
    should_process_event,
)


STATE_STORE: Dict[str, OrderFulfillmentState] = {}


def allocate_order(payload: dict) -> dict:
    order_id = payload.get("order_id")
    if order_id:
        if order_id not in STATE_STORE:
            STATE_STORE[order_id] = OrderFulfillmentState(
                order_id=order_id,
                current_status=FulfillmentStatus.QUEUED,
            )
    return {"status": "queued", **payload}


def process_pending_events(state: OrderFulfillmentState) -> List[StatusTransition]:
    transitions = []
    sorted_events = sorted(state.pending_events, key=lambda e: e.sequence if e.sequence else 0)
    
    for event in sorted_events[:]:
        should_process, is_pending = should_process_event(state, event)
        
        if should_process:
            result = _process_single_event(state, event, skip_duplicate_check=True)
            if result.transition:
                transitions.append(result.transition)
            state.pending_events.remove(event)
        elif not is_pending:
            state.pending_events.remove(event)
    
    return transitions


def _process_single_event(
    state: OrderFulfillmentState,
    event: FulfillmentEvent,
    skip_duplicate_check: bool = False
) -> EventProcessingResult:
    if not skip_duplicate_check and is_duplicate_event(state, event.event_id):
        return EventProcessingResult(
            success=True,
            order_id=state.order_id,
            current_status=state.current_status,
            event_id=event.event_id,
            is_duplicate=True,
            is_pending=False,
            transition=None,
            error=None
        )
    
    if event.event_type == EventType.ORDER_CREATED:
        state.processed_events.add(event.event_id)
        if event.sequence is not None:
            state.last_sequence = event.sequence
        state.last_event_timestamp = event.timestamp
        state.updated_at = datetime.now()
        return EventProcessingResult(
            success=True,
            order_id=state.order_id,
            current_status=state.current_status,
            event_id=event.event_id,
            is_duplicate=False,
            is_pending=False,
            transition=None,
            error=None
        )
    
    next_status = get_next_state(state.current_status, event.event_type)
    
    if next_status is None:
        if event.event_type == EventType.STATUS_UPDATED:
            new_status = event.payload.get("status")
            if new_status:
                try:
                    next_status = FulfillmentStatus(new_status)
                except ValueError:
                    return EventProcessingResult(
                        success=False,
                        order_id=state.order_id,
                        current_status=state.current_status,
                        event_id=event.event_id,
                        is_duplicate=False,
                        is_pending=False,
                        transition=None,
                        error=ErrorResponse(
                            error_code=ErrorCode.INVALID_TRANSITION,
                            message=f"Invalid status: {new_status}",
                            details={"event_id": event.event_id, "requested_status": new_status}
                        )
                    )
        else:
            return EventProcessingResult(
                success=False,
                order_id=state.order_id,
                current_status=state.current_status,
                event_id=event.event_id,
                is_duplicate=False,
                is_pending=False,
                transition=None,
                error=ErrorResponse(
                    error_code=ErrorCode.INVALID_TRANSITION,
                    message=f"Invalid transition from {state.current_status.value} with event {event.event_type.value}",
                    details={
                        "event_id": event.event_id,
                        "current_status": state.current_status.value,
                        "event_type": event.event_type.value
                    }
                )
            )
    
    transition = create_status_transition(
        order_id=state.order_id,
        event_id=event.event_id,
        from_status=state.current_status,
        to_status=next_status,
        event_source=event.source,
        event_type=event.event_type,
        payload=event.payload
    )
    
    state.current_status = next_status
    state.status_history.append(transition.model_dump())
    state.processed_events.add(event.event_id)
    
    if event.sequence is not None:
        state.last_sequence = event.sequence
    
    state.last_event_timestamp = event.timestamp
    state.updated_at = datetime.now()
    
    return EventProcessingResult(
        success=True,
        order_id=state.order_id,
        current_status=state.current_status,
        event_id=event.event_id,
        is_duplicate=False,
        is_pending=False,
        transition=transition,
        error=None
    )


def process_event(
    event: FulfillmentEvent,
    raw_payload: str,
    verify_signature_flag: bool = True
) -> EventProcessingResult:
    if verify_signature_flag:
        is_valid, error = verify_signature(event, raw_payload)
        if not is_valid:
            return EventProcessingResult(
                success=False,
                order_id=event.order_id,
                current_status=FulfillmentStatus.CREATED,
                event_id=event.event_id,
                is_duplicate=False,
                is_pending=False,
                transition=None,
                error=error
            )
    
    state = STATE_STORE.get(event.order_id)
    
    if state is None:
        initial_status = FulfillmentStatus.CREATED
        if event.event_type == EventType.ORDER_CREATED:
            state = OrderFulfillmentState(
                order_id=event.order_id,
                current_status=initial_status,
            )
            STATE_STORE[event.order_id] = state
        else:
            return EventProcessingResult(
                success=False,
                order_id=event.order_id,
                current_status=initial_status,
                event_id=event.event_id,
                is_duplicate=False,
                is_pending=False,
                transition=None,
                error=ErrorResponse(
                    error_code=ErrorCode.ORDER_NOT_FOUND,
                    message=f"Order not found: {event.order_id}",
                    details={"event_id": event.event_id, "order_id": event.order_id}
                )
            )
    
    if is_duplicate_event(state, event.event_id):
        return EventProcessingResult(
            success=True,
            order_id=state.order_id,
            current_status=state.current_status,
            event_id=event.event_id,
            is_duplicate=True,
            is_pending=False,
            transition=None,
            error=None
        )
    
    should_process, is_pending = should_process_event(state, event)
    
    if is_pending:
        state.pending_events.append(event)
        return EventProcessingResult(
            success=True,
            order_id=state.order_id,
            current_status=state.current_status,
            event_id=event.event_id,
            is_duplicate=False,
            is_pending=True,
            transition=None,
            error=None
        )
    
    if not should_process and not is_pending:
        return EventProcessingResult(
            success=False,
            order_id=state.order_id,
            current_status=state.current_status,
            event_id=event.event_id,
            is_duplicate=False,
            is_pending=False,
            transition=None,
            error=ErrorResponse(
                error_code=ErrorCode.INVALID_EVENT,
                message=f"Event sequence is out of order and cannot be processed",
                details={
                    "event_id": event.event_id,
                    "event_sequence": event.sequence,
                    "last_sequence": state.last_sequence
                }
            )
        )
    
    result = _process_single_event(state, event, skip_duplicate_check=True)
    
    if result.success:
        process_pending_events(state)
    
    return result


def get_order_state(order_id: str) -> Optional[OrderFulfillmentState]:
    return STATE_STORE.get(order_id)


def get_status_history(order_id: str) -> List[dict]:
    state = STATE_STORE.get(order_id)
    if state:
        return state.status_history
    return []


def clear_state_store():
    STATE_STORE.clear()
