from datetime import datetime
from enum import Enum
from typing import Optional, Dict, Any
from pydantic import BaseModel, Field


class FulfillmentStatus(str, Enum):
    CREATED = "created"
    QUEUED = "queued"
    ALLOCATED = "allocated"
    PICKING = "picking"
    PICKED = "picked"
    PACKING = "packing"
    PACKED = "packed"
    SHIPPED = "shipped"
    IN_TRANSIT = "in_transit"
    OUT_FOR_DELIVERY = "out_for_delivery"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"
    RETURNED = "returned"
    FAILED = "failed"


class EventSource(str, Enum):
    WAREHOUSE = "warehouse"
    CARRIER = "carrier"
    CUSTOMER_SERVICE = "customer_service"


class EventType(str, Enum):
    ORDER_CREATED = "order_created"
    ORDER_ALLOCATED = "order_allocated"
    ORDER_CANCELLED = "order_cancelled"
    PICKING_STARTED = "picking_started"
    PICKING_COMPLETED = "picking_completed"
    PACKING_STARTED = "packing_started"
    PACKING_COMPLETED = "packing_completed"
    SHIPMENT_CREATED = "shipment_created"
    SHIPMENT_IN_TRANSIT = "shipment_in_transit"
    SHIPMENT_OUT_FOR_DELIVERY = "shipment_out_for_delivery"
    SHIPMENT_DELIVERED = "shipment_delivered"
    SHIPMENT_FAILED = "shipment_failed"
    RETURN_INITIATED = "return_initiated"
    RETURN_COMPLETED = "return_completed"
    STATUS_UPDATED = "status_updated"


class FulfillmentEvent(BaseModel):
    event_id: str = Field(..., description="事件唯一ID，用于幂等")
    order_id: str = Field(..., description="订单ID")
    event_type: EventType = Field(..., description="事件类型")
    source: EventSource = Field(..., description="事件来源")
    timestamp: datetime = Field(default_factory=datetime.now, description="事件发生时间")
    sequence: Optional[int] = Field(None, description="事件序列号，用于处理乱序")
    payload: Dict[str, Any] = Field(default_factory=dict, description="事件附加数据")
    signature: Optional[str] = Field(None, description="事件签名")


class StatusTransition(BaseModel):
    transition_id: str = Field(..., description="转换记录ID")
    order_id: str = Field(..., description="订单ID")
    event_id: str = Field(..., description="触发转换的事件ID")
    from_status: FulfillmentStatus = Field(..., description="转换前状态")
    to_status: FulfillmentStatus = Field(..., description="转换后状态")
    event_source: EventSource = Field(..., description="事件来源")
    event_type: EventType = Field(..., description="事件类型")
    timestamp: datetime = Field(default_factory=datetime.now, description="转换时间")
    payload: Dict[str, Any] = Field(default_factory=dict, description="附加数据")


class OrderFulfillmentState(BaseModel):
    order_id: str = Field(..., description="订单ID")
    current_status: FulfillmentStatus = Field(..., description="当前履约状态")
    status_history: list = Field(default_factory=list, description="状态变更历史")
    processed_events: set = Field(default_factory=set, description="已处理的事件ID集合，用于幂等")
    pending_events: list = Field(default_factory=list, description="等待处理的事件（乱序时暂存）")
    last_sequence: Optional[int] = Field(None, description="最后处理的事件序列号")
    last_event_timestamp: Optional[datetime] = Field(None, description="最后处理的事件时间戳")
    created_at: datetime = Field(default_factory=datetime.now, description="创建时间")
    updated_at: datetime = Field(default_factory=datetime.now, description="更新时间")


class ErrorCode(str, Enum):
    INVALID_SIGNATURE = "invalid_signature"
    INVALID_EVENT = "invalid_event"
    DUPLICATE_EVENT = "duplicate_event"
    INVALID_TRANSITION = "invalid_transition"
    ORDER_NOT_FOUND = "order_not_found"
    INVALID_PAYLOAD = "invalid_payload"
    INTERNAL_ERROR = "internal_error"


class ErrorResponse(BaseModel):
    error_code: ErrorCode = Field(..., description="错误码")
    message: str = Field(..., description="错误描述")
    details: Dict[str, Any] = Field(default_factory=dict, description="详细信息")
    timestamp: datetime = Field(default_factory=datetime.now, description="错误时间")


class EventProcessingResult(BaseModel):
    success: bool = Field(..., description="处理是否成功")
    order_id: str = Field(..., description="订单ID")
    current_status: FulfillmentStatus = Field(..., description="当前状态")
    event_id: str = Field(..., description="事件ID")
    is_duplicate: bool = Field(default=False, description="是否为重复事件")
    is_pending: bool = Field(default=False, description="是否被暂存（乱序）")
    transition: Optional[StatusTransition] = Field(None, description="状态转换记录（如有）")
    error: Optional[ErrorResponse] = Field(None, description="错误信息（如有）")
