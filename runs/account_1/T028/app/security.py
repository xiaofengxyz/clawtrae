import hashlib
import hmac
from typing import Dict, Tuple, Optional
from .models import (
    EventSource,
    FulfillmentEvent,
    ErrorCode,
    ErrorResponse,
)


WEBHOOK_SECRETS: Dict[EventSource, str] = {
    EventSource.WAREHOUSE: "warehouse_secret_key_123",
    EventSource.CARRIER: "carrier_secret_key_456",
    EventSource.CUSTOMER_SERVICE: "cs_secret_key_789",
}


def generate_signature(payload: str, secret: str) -> str:
    return hmac.new(
        secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()


def verify_signature(
    event: FulfillmentEvent, 
    raw_payload: str
) -> Tuple[bool, Optional[ErrorResponse]]:
    if event.source not in WEBHOOK_SECRETS:
        return False, ErrorResponse(
            error_code=ErrorCode.INVALID_SIGNATURE,
            message=f"Unknown event source: {event.source}",
            details={"source": event.source.value}
        )
    
    secret = WEBHOOK_SECRETS[event.source]
    
    if event.signature is None:
        return False, ErrorResponse(
            error_code=ErrorCode.INVALID_SIGNATURE,
            message="Missing signature",
            details={"event_id": event.event_id}
        )
    
    expected_signature = generate_signature(raw_payload, secret)
    
    if not hmac.compare_digest(event.signature, expected_signature):
        return False, ErrorResponse(
            error_code=ErrorCode.INVALID_SIGNATURE,
            message="Invalid signature",
            details={
                "event_id": event.event_id,
                "expected": expected_signature[:8] + "...",
                "received": event.signature[:8] + "..."
            }
        )
    
    return True, None
