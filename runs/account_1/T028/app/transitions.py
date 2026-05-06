from .models import (
    FulfillmentStatus,
    EventType,
    FulfillmentEvent,
    StatusTransition,
    OrderFulfillmentState,
)


TRANSITION_RULES = {
    FulfillmentStatus.CREATED: {
        EventType.ORDER_ALLOCATED: FulfillmentStatus.ALLOCATED,
        EventType.ORDER_CANCELLED: FulfillmentStatus.CANCELLED,
    },
    FulfillmentStatus.QUEUED: {
        EventType.ORDER_ALLOCATED: FulfillmentStatus.ALLOCATED,
        EventType.ORDER_CANCELLED: FulfillmentStatus.CANCELLED,
    },
    FulfillmentStatus.ALLOCATED: {
        EventType.PICKING_STARTED: FulfillmentStatus.PICKING,
        EventType.ORDER_CANCELLED: FulfillmentStatus.CANCELLED,
    },
    FulfillmentStatus.PICKING: {
        EventType.PICKING_COMPLETED: FulfillmentStatus.PICKED,
        EventType.ORDER_CANCELLED: FulfillmentStatus.CANCELLED,
    },
    FulfillmentStatus.PICKED: {
        EventType.PACKING_STARTED: FulfillmentStatus.PACKING,
        EventType.ORDER_CANCELLED: FulfillmentStatus.CANCELLED,
    },
    FulfillmentStatus.PACKING: {
        EventType.PACKING_COMPLETED: FulfillmentStatus.PACKED,
        EventType.ORDER_CANCELLED: FulfillmentStatus.CANCELLED,
    },
    FulfillmentStatus.PACKED: {
        EventType.SHIPMENT_CREATED: FulfillmentStatus.SHIPPED,
        EventType.ORDER_CANCELLED: FulfillmentStatus.CANCELLED,
    },
    FulfillmentStatus.SHIPPED: {
        EventType.SHIPMENT_IN_TRANSIT: FulfillmentStatus.IN_TRANSIT,
        EventType.SHIPMENT_FAILED: FulfillmentStatus.FAILED,
    },
    FulfillmentStatus.IN_TRANSIT: {
        EventType.SHIPMENT_OUT_FOR_DELIVERY: FulfillmentStatus.OUT_FOR_DELIVERY,
        EventType.SHIPMENT_FAILED: FulfillmentStatus.FAILED,
    },
    FulfillmentStatus.OUT_FOR_DELIVERY: {
        EventType.SHIPMENT_DELIVERED: FulfillmentStatus.DELIVERED,
        EventType.SHIPMENT_FAILED: FulfillmentStatus.FAILED,
        EventType.RETURN_INITIATED: FulfillmentStatus.RETURNED,
    },
    FulfillmentStatus.DELIVERED: {
        EventType.RETURN_INITIATED: FulfillmentStatus.RETURNED,
    },
    FulfillmentStatus.RETURNED: {
        EventType.RETURN_COMPLETED: FulfillmentStatus.RETURNED,
    },
    FulfillmentStatus.CANCELLED: {},
    FulfillmentStatus.FAILED: {},
}


def get_next_state(current_status: FulfillmentStatus, event_type: EventType):
    if event_type == EventType.STATUS_UPDATED:
        return None
    
    transitions = TRANSITION_RULES.get(current_status, {})
    
    if event_type in transitions:
        return transitions[event_type]
    
    return None
