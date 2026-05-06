import json
import pytest
from datetime import datetime
from app.services import (
    allocate_order,
    record_audit,
    process_event,
    generate_signature,
    verify_signature,
    is_duplicate_event,
    should_process_event,
    get_next_state,
    get_order_state,
    get_status_history,
    clear_state_store,
    WEBHOOK_SECRETS,
    TRANSITION_RULES,
)
from app.models import (
    FulfillmentStatus,
    EventSource,
    EventType,
    FulfillmentEvent,
    OrderFulfillmentState,
    ErrorCode,
)


@pytest.fixture(autouse=True)
def setup_and_teardown():
    clear_state_store()
    yield
    clear_state_store()


def test_allocate_order_default_state():
    assert allocate_order({"order_id": "O-1"})["status"] == "queued"


def test_record_audit_version():
    assert record_audit("created", "O-1")["version"] == 1


def test_generate_signature():
    payload = '{"event_id":"test-1","order_id":"O-1"}'
    secret = "test_secret"
    
    signature = generate_signature(payload, secret)
    
    assert signature is not None
    assert len(signature) == 64


def test_verify_signature_valid():
    payload = {"event_id": "test-1", "order_id": "O-1"}
    raw_payload = json.dumps(payload, separators=(',', ':'))
    secret = WEBHOOK_SECRETS[EventSource.WAREHOUSE]
    signature = generate_signature(raw_payload, secret)
    
    event = FulfillmentEvent(
        event_id="test-1",
        order_id="O-1",
        event_type=EventType.ORDER_CREATED,
        source=EventSource.WAREHOUSE,
        signature=signature,
    )
    
    is_valid, error = verify_signature(event, raw_payload)
    
    assert is_valid is True
    assert error is None


def test_verify_signature_invalid():
    payload = {"event_id": "test-1", "order_id": "O-1"}
    raw_payload = json.dumps(payload, separators=(',', ':'))
    
    event = FulfillmentEvent(
        event_id="test-1",
        order_id="O-1",
        event_type=EventType.ORDER_CREATED,
        source=EventSource.WAREHOUSE,
        signature="invalid_signature",
    )
    
    is_valid, error = verify_signature(event, raw_payload)
    
    assert is_valid is False
    assert error is not None
    assert error.error_code == ErrorCode.INVALID_SIGNATURE


def test_verify_signature_missing():
    payload = {"event_id": "test-1", "order_id": "O-1"}
    raw_payload = json.dumps(payload, separators=(',', ':'))
    
    event = FulfillmentEvent(
        event_id="test-1",
        order_id="O-1",
        event_type=EventType.ORDER_CREATED,
        source=EventSource.WAREHOUSE,
        signature=None,
    )
    
    is_valid, error = verify_signature(event, raw_payload)
    
    assert is_valid is False
    assert error is not None
    assert error.error_code == ErrorCode.INVALID_SIGNATURE


def test_is_duplicate_event_true():
    state = OrderFulfillmentState(
        order_id="O-1",
        current_status=FulfillmentStatus.CREATED,
        processed_events={"event-1", "event-2"},
    )
    
    assert is_duplicate_event(state, "event-1") is True
    assert is_duplicate_event(state, "event-2") is True


def test_is_duplicate_event_false():
    state = OrderFulfillmentState(
        order_id="O-1",
        current_status=FulfillmentStatus.CREATED,
        processed_events={"event-1"},
    )
    
    assert is_duplicate_event(state, "event-2") is False


def test_should_process_event_no_sequence():
    state = OrderFulfillmentState(
        order_id="O-1",
        current_status=FulfillmentStatus.CREATED,
    )
    
    event = FulfillmentEvent(
        event_id="test-1",
        order_id="O-1",
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        sequence=None,
    )
    
    should_process, is_pending = should_process_event(state, event)
    
    assert should_process is True
    assert is_pending is False


def test_should_process_event_first_sequence():
    state = OrderFulfillmentState(
        order_id="O-1",
        current_status=FulfillmentStatus.CREATED,
        last_sequence=None,
    )
    
    event = FulfillmentEvent(
        event_id="test-1",
        order_id="O-1",
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        sequence=1,
    )
    
    should_process, is_pending = should_process_event(state, event)
    
    assert should_process is True
    assert is_pending is False


def test_should_process_event_out_of_order_pending():
    state = OrderFulfillmentState(
        order_id="O-1",
        current_status=FulfillmentStatus.CREATED,
        last_sequence=1,
    )
    
    event = FulfillmentEvent(
        event_id="test-1",
        order_id="O-1",
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        sequence=3,
    )
    
    should_process, is_pending = should_process_event(state, event)
    
    assert should_process is False
    assert is_pending is True


def test_should_process_event_correct_sequence():
    state = OrderFulfillmentState(
        order_id="O-1",
        current_status=FulfillmentStatus.CREATED,
        last_sequence=1,
    )
    
    event = FulfillmentEvent(
        event_id="test-1",
        order_id="O-1",
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        sequence=2,
    )
    
    should_process, is_pending = should_process_event(state, event)
    
    assert should_process is True
    assert is_pending is False


def test_get_next_state_valid_transition():
    next_state = get_next_state(FulfillmentStatus.ALLOCATED, EventType.PICKING_STARTED)
    
    assert next_state == FulfillmentStatus.PICKING


def test_get_next_state_invalid_transition():
    next_state = get_next_state(FulfillmentStatus.ALLOCATED, EventType.SHIPMENT_DELIVERED)
    
    assert next_state is None


def test_process_event_order_created():
    event = FulfillmentEvent(
        event_id="event-1",
        order_id="O-100",
        event_type=EventType.ORDER_CREATED,
        source=EventSource.CUSTOMER_SERVICE,
        timestamp=datetime.now(),
        payload={},
        signature=None,
    )
    
    result = process_event(event, "{}", verify_signature_flag=False)
    
    assert result.success is True
    assert result.order_id == "O-100"
    assert result.current_status == FulfillmentStatus.CREATED
    assert result.is_duplicate is False
    
    state = get_order_state("O-100")
    assert state is not None
    assert state.current_status == FulfillmentStatus.CREATED
    assert "event-1" in state.processed_events


def test_process_event_full_flow():
    order_id = "O-200"
    
    create_event = FulfillmentEvent(
        event_id="create-1",
        order_id=order_id,
        event_type=EventType.ORDER_CREATED,
        source=EventSource.CUSTOMER_SERVICE,
        sequence=1,
        payload={},
        signature=None,
    )
    result = process_event(create_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.CREATED
    
    allocate_event = FulfillmentEvent(
        event_id="allocate-1",
        order_id=order_id,
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        sequence=2,
        payload={},
        signature=None,
    )
    result = process_event(allocate_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.ALLOCATED
    assert result.transition is not None
    assert result.transition.from_status == FulfillmentStatus.CREATED
    assert result.transition.to_status == FulfillmentStatus.ALLOCATED
    
    picking_event = FulfillmentEvent(
        event_id="picking-1",
        order_id=order_id,
        event_type=EventType.PICKING_STARTED,
        source=EventSource.WAREHOUSE,
        sequence=3,
        payload={},
        signature=None,
    )
    result = process_event(picking_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.PICKING
    
    picked_event = FulfillmentEvent(
        event_id="picked-1",
        order_id=order_id,
        event_type=EventType.PICKING_COMPLETED,
        source=EventSource.WAREHOUSE,
        sequence=4,
        payload={},
        signature=None,
    )
    result = process_event(picked_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.PICKED
    
    packing_event = FulfillmentEvent(
        event_id="packing-1",
        order_id=order_id,
        event_type=EventType.PACKING_STARTED,
        source=EventSource.WAREHOUSE,
        sequence=5,
        payload={},
        signature=None,
    )
    result = process_event(packing_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.PACKING
    
    packed_event = FulfillmentEvent(
        event_id="packed-1",
        order_id=order_id,
        event_type=EventType.PACKING_COMPLETED,
        source=EventSource.WAREHOUSE,
        sequence=6,
        payload={},
        signature=None,
    )
    result = process_event(packed_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.PACKED
    
    shipped_event = FulfillmentEvent(
        event_id="shipped-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_CREATED,
        source=EventSource.CARRIER,
        sequence=7,
        payload={},
        signature=None,
    )
    result = process_event(shipped_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.SHIPPED
    
    in_transit_event = FulfillmentEvent(
        event_id="in_transit-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_IN_TRANSIT,
        source=EventSource.CARRIER,
        sequence=8,
        payload={},
        signature=None,
    )
    result = process_event(in_transit_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.IN_TRANSIT
    
    out_for_delivery_event = FulfillmentEvent(
        event_id="out_for_delivery-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_OUT_FOR_DELIVERY,
        source=EventSource.CARRIER,
        sequence=9,
        payload={},
        signature=None,
    )
    result = process_event(out_for_delivery_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.OUT_FOR_DELIVERY
    
    delivered_event = FulfillmentEvent(
        event_id="delivered-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_DELIVERED,
        source=EventSource.CARRIER,
        sequence=10,
        payload={},
        signature=None,
    )
    result = process_event(delivered_event, "{}", verify_signature_flag=False)
    assert result.success is True
    assert result.current_status == FulfillmentStatus.DELIVERED
    
    history = get_status_history(order_id)
    assert len(history) == 10
    
    final_state = get_order_state(order_id)
    assert final_state.current_status == FulfillmentStatus.DELIVERED
    assert final_state.last_sequence == 10


def test_process_event_duplicate_idempotent():
    order_id = "O-300"
    
    create_event = FulfillmentEvent(
        event_id="create-1",
        order_id=order_id,
        event_type=EventType.ORDER_CREATED,
        source=EventSource.CUSTOMER_SERVICE,
        payload={},
        signature=None,
    )
    result1 = process_event(create_event, "{}", verify_signature_flag=False)
    assert result1.success is True
    assert result1.is_duplicate is False
    
    result2 = process_event(create_event, "{}", verify_signature_flag=False)
    assert result2.success is True
    assert result2.is_duplicate is True
    
    state = get_order_state(order_id)
    assert len(state.status_history) == 0


def test_process_event_out_of_order_pending():
    order_id = "O-400"
    
    allocate_event = FulfillmentEvent(
        event_id="allocate-1",
        order_id=order_id,
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        sequence=2,
        payload={},
        signature=None,
    )
    result = process_event(allocate_event, "{}", verify_signature_flag=False)
    
    assert result.success is True
    assert result.is_pending is True
    assert result.current_status == FulfillmentStatus.CREATED
    
    state = get_order_state(order_id)
    assert state is None
    
    create_event = FulfillmentEvent(
        event_id="create-1",
        order_id=order_id,
        event_type=EventType.ORDER_CREATED,
        source=EventSource.CUSTOMER_SERVICE,
        sequence=1,
        payload={},
        signature=None,
    )
    result = process_event(create_event, "{}", verify_signature_flag=False)
    
    assert result.success is True
    assert result.is_pending is False
    assert result.current_status == FulfillmentStatus.ALLOCATED
    
    state = get_order_state(order_id)
    assert state is not None
    assert state.current_status == FulfillmentStatus.ALLOCATED
    assert state.last_sequence == 2
    assert len(state.status_history) == 1
    assert len(state.pending_events) == 0


def test_process_event_invalid_transition():
    order_id = "O-500"
    
    create_event = FulfillmentEvent(
        event_id="create-1",
        order_id=order_id,
        event_type=EventType.ORDER_CREATED,
        source=EventSource.CUSTOMER_SERVICE,
        payload={},
        signature=None,
    )
    process_event(create_event, "{}", verify_signature_flag=False)
    
    invalid_event = FulfillmentEvent(
        event_id="invalid-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_DELIVERED,
        source=EventSource.CARRIER,
        payload={},
        signature=None,
    )
    result = process_event(invalid_event, "{}", verify_signature_flag=False)
    
    assert result.success is False
    assert result.error is not None
    assert result.error.error_code == ErrorCode.INVALID_TRANSITION


def test_process_event_order_not_found():
    event = FulfillmentEvent(
        event_id="event-1",
        order_id="NONEXISTENT",
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        payload={},
        signature=None,
    )
    
    result = process_event(event, "{}", verify_signature_flag=False)
    
    assert result.success is False
    assert result.error is not None
    assert result.error.error_code == ErrorCode.ORDER_NOT_FOUND


def test_process_event_cancelled_flow():
    order_id = "O-600"
    
    create_event = FulfillmentEvent(
        event_id="create-1",
        order_id=order_id,
        event_type=EventType.ORDER_CREATED,
        source=EventSource.CUSTOMER_SERVICE,
        payload={},
        signature=None,
    )
    process_event(create_event, "{}", verify_signature_flag=False)
    
    allocate_event = FulfillmentEvent(
        event_id="allocate-1",
        order_id=order_id,
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        payload={},
        signature=None,
    )
    process_event(allocate_event, "{}", verify_signature_flag=False)
    
    cancel_event = FulfillmentEvent(
        event_id="cancel-1",
        order_id=order_id,
        event_type=EventType.ORDER_CANCELLED,
        source=EventSource.CUSTOMER_SERVICE,
        payload={"reason": "customer_request"},
        signature=None,
    )
    result = process_event(cancel_event, "{}", verify_signature_flag=False)
    
    assert result.success is True
    assert result.current_status == FulfillmentStatus.CANCELLED
    assert result.transition is not None
    assert result.transition.from_status == FulfillmentStatus.ALLOCATED
    assert result.transition.to_status == FulfillmentStatus.CANCELLED


def test_process_event_return_flow():
    order_id = "O-700"
    
    create_event = FulfillmentEvent(
        event_id="create-1",
        order_id=order_id,
        event_type=EventType.ORDER_CREATED,
        source=EventSource.CUSTOMER_SERVICE,
        payload={},
        signature=None,
    )
    process_event(create_event, "{}", verify_signature_flag=False)
    
    allocate_event = FulfillmentEvent(
        event_id="allocate-1",
        order_id=order_id,
        event_type=EventType.ORDER_ALLOCATED,
        source=EventSource.WAREHOUSE,
        payload={},
        signature=None,
    )
    process_event(allocate_event, "{}", verify_signature_flag=False)
    
    picking_event = FulfillmentEvent(
        event_id="picking-1",
        order_id=order_id,
        event_type=EventType.PICKING_STARTED,
        source=EventSource.WAREHOUSE,
        payload={},
        signature=None,
    )
    process_event(picking_event, "{}", verify_signature_flag=False)
    
    picked_event = FulfillmentEvent(
        event_id="picked-1",
        order_id=order_id,
        event_type=EventType.PICKING_COMPLETED,
        source=EventSource.WAREHOUSE,
        payload={},
        signature=None,
    )
    process_event(picked_event, "{}", verify_signature_flag=False)
    
    packing_event = FulfillmentEvent(
        event_id="packing-1",
        order_id=order_id,
        event_type=EventType.PACKING_STARTED,
        source=EventSource.WAREHOUSE,
        payload={},
        signature=None,
    )
    process_event(packing_event, "{}", verify_signature_flag=False)
    
    packed_event = FulfillmentEvent(
        event_id="packed-1",
        order_id=order_id,
        event_type=EventType.PACKING_COMPLETED,
        source=EventSource.WAREHOUSE,
        payload={},
        signature=None,
    )
    process_event(packed_event, "{}", verify_signature_flag=False)
    
    shipped_event = FulfillmentEvent(
        event_id="shipped-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_CREATED,
        source=EventSource.CARRIER,
        payload={},
        signature=None,
    )
    process_event(shipped_event, "{}", verify_signature_flag=False)
    
    in_transit_event = FulfillmentEvent(
        event_id="in_transit-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_IN_TRANSIT,
        source=EventSource.CARRIER,
        payload={},
        signature=None,
    )
    process_event(in_transit_event, "{}", verify_signature_flag=False)
    
    out_for_delivery_event = FulfillmentEvent(
        event_id="out_for_delivery-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_OUT_FOR_DELIVERY,
        source=EventSource.CARRIER,
        payload={},
        signature=None,
    )
    process_event(out_for_delivery_event, "{}", verify_signature_flag=False)
    
    delivered_event = FulfillmentEvent(
        event_id="delivered-1",
        order_id=order_id,
        event_type=EventType.SHIPMENT_DELIVERED,
        source=EventSource.CARRIER,
        payload={},
        signature=None,
    )
    process_event(delivered_event, "{}", verify_signature_flag=False)
    
    return_event = FulfillmentEvent(
        event_id="return-1",
        order_id=order_id,
        event_type=EventType.RETURN_INITIATED,
        source=EventSource.CUSTOMER_SERVICE,
        payload={"reason": "defective"},
        signature=None,
    )
    result = process_event(return_event, "{}", verify_signature_flag=False)
    
    assert result.success is True
    assert result.current_status == FulfillmentStatus.RETURNED
    assert result.transition is not None
    assert result.transition.from_status == FulfillmentStatus.DELIVERED
    assert result.transition.to_status == FulfillmentStatus.RETURNED


def test_allocate_order_backward_compatible():
    result = allocate_order({"order_id": "O-COMPAT-1", "extra": "data"})
    
    assert result["status"] == "queued"
    assert result["order_id"] == "O-COMPAT-1"
    assert result["extra"] == "data"
    
    state = get_order_state("O-COMPAT-1")
    assert state is not None
    assert state.current_status == FulfillmentStatus.QUEUED
