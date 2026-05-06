import json
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.responses import JSONResponse

from .services import (
    allocate_order,
    process_event,
    get_order_state,
    get_status_history,
    generate_signature,
    clear_state_store,
    WEBHOOK_SECRETS,
)
from .models import (
    FulfillmentEvent,
    FulfillmentStatus,
    EventProcessingResult,
    ErrorCode,
)


app = FastAPI(title="MeridianOps Core API")


@app.get("/health")
async def health():
    return {"ok": True}


@app.post("/orders/{order_id}/allocate")
async def allocate(order_id: str):
    return allocate_order({"order_id": order_id})


@app.post("/webhook/events")
async def receive_webhook_event(request: Request):
    raw_body = await request.body()
    raw_payload = raw_body.decode("utf-8")
    
    try:
        payload = json.loads(raw_payload)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error_code": ErrorCode.INVALID_PAYLOAD.value,
                "message": "Invalid JSON payload"
            }
        )
    
    try:
        event = FulfillmentEvent.model_validate(payload)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error_code": ErrorCode.INVALID_PAYLOAD.value,
                "message": f"Invalid event payload: {str(e)}"
            }
        )
    
    result = process_event(event, raw_payload, verify_signature_flag=True)
    
    if not result.success:
        if result.error:
            error_details = {
                "error_code": result.error.error_code.value,
                "message": result.error.message,
                "details": result.error.details
            }
            
            if result.error.error_code == ErrorCode.INVALID_SIGNATURE:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=error_details
                )
            elif result.error.error_code == ErrorCode.ORDER_NOT_FOUND:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=error_details
                )
            elif result.error.error_code == ErrorCode.INVALID_TRANSITION:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=error_details
                )
            else:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=error_details
                )
    
    response_data = {
        "success": result.success,
        "order_id": result.order_id,
        "current_status": result.current_status.value,
        "event_id": result.event_id,
        "is_duplicate": result.is_duplicate,
        "is_pending": result.is_pending,
    }
    
    if result.transition:
        response_data["transition"] = {
            "transition_id": result.transition.transition_id,
            "from_status": result.transition.from_status.value,
            "to_status": result.transition.to_status.value,
            "event_source": result.transition.event_source.value,
            "event_type": result.transition.event_type.value,
            "timestamp": result.transition.timestamp.isoformat(),
        }
    
    status_code = status.HTTP_200_OK
    if result.is_pending:
        status_code = status.HTTP_202_ACCEPTED
    elif result.is_duplicate:
        status_code = status.HTTP_200_OK
    
    return JSONResponse(content=response_data, status_code=status_code)


@app.get("/orders/{order_id}/status")
async def get_order_status(order_id: str):
    state = get_order_state(order_id)
    
    if state is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": ErrorCode.ORDER_NOT_FOUND.value,
                "message": f"Order not found: {order_id}"
            }
        )
    
    return {
        "order_id": state.order_id,
        "current_status": state.current_status.value,
        "created_at": state.created_at.isoformat(),
        "updated_at": state.updated_at.isoformat(),
        "last_sequence": state.last_sequence,
        "pending_events_count": len(state.pending_events),
    }


@app.get("/orders/{order_id}/history")
async def get_order_status_history(order_id: str):
    state = get_order_state(order_id)
    
    if state is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": ErrorCode.ORDER_NOT_FOUND.value,
                "message": f"Order not found: {order_id}"
            }
        )
    
    history = get_status_history(order_id)
    
    return {
        "order_id": order_id,
        "current_status": state.current_status.value,
        "history": history,
    }


@app.post("/test/generate-signature")
async def generate_test_signature(source: str, payload: dict):
    from .models import EventSource
    
    try:
        event_source = EventSource(source)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error_code": ErrorCode.INVALID_PAYLOAD.value,
                "message": f"Invalid source: {source}"
            }
        )
    
    if event_source not in WEBHOOK_SECRETS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error_code": ErrorCode.INVALID_PAYLOAD.value,
                "message": f"Unknown source: {source}"
            }
        )
    
    raw_payload = json.dumps(payload, separators=(',', ':'))
    signature = generate_signature(raw_payload, WEBHOOK_SECRETS[event_source])
    
    return {
        "source": source,
        "raw_payload": raw_payload,
        "signature": signature,
    }


@app.post("/test/clear-state")
async def clear_test_state():
    clear_state_store()
    return {"message": "State store cleared"}
