def allocate_order(payload: dict) -> dict:
    return {"status": "queued", **payload}


def record_audit(event: str, entity_id: str) -> dict:
    return {"event": event, "entity_id": entity_id, "version": 1}
