from typing import Dict, Optional, Any
from enum import Enum
from dataclasses import dataclass, field
from datetime import datetime


class IdempotencyStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    ROLLED_BACK = "rolled_back"


class AllocationStatus(str, Enum):
    QUEUED = "queued"
    LOCKED = "locked"
    FAILED = "failed"
    ROLLED_BACK = "rolled_back"


@dataclass
class IdempotencyRecord:
    idempotency_key: str
    order_id: str
    status: IdempotencyStatus
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)
    version: int = 1


@dataclass
class InventoryLock:
    order_id: str
    sku: str
    quantity: int
    locked_at: datetime = field(default_factory=datetime.utcnow)
    is_active: bool = True


@dataclass
class AuditRecord:
    event: str
    entity_type: str
    entity_id: str
    version: int
    idempotency_key: str
    created_at: datetime = field(default_factory=datetime.utcnow)
    details: Optional[Dict[str, Any]] = None


class IdempotencyStore:
    def __init__(self):
        self._records: Dict[str, IdempotencyRecord] = {}
    
    def get(self, key: str) -> Optional[IdempotencyRecord]:
        return self._records.get(key)
    
    def create(self, key: str, order_id: str) -> IdempotencyRecord:
        if key in self._records:
            raise ValueError(f"Idempotency key {key} already exists")
        
        record = IdempotencyRecord(
            idempotency_key=key,
            order_id=order_id,
            status=IdempotencyStatus.PENDING
        )
        self._records[key] = record
        return record
    
    def update_status(
        self, 
        key: str, 
        status: IdempotencyStatus,
        result: Optional[Dict[str, Any]] = None,
        error: Optional[str] = None,
        increment_version: bool = False
    ) -> IdempotencyRecord:
        record = self._records.get(key)
        if not record:
            raise ValueError(f"Idempotency key {key} not found")
        
        record.status = status
        if result is not None:
            record.result = result
        if error is not None:
            record.error = error
        if increment_version:
            record.version += 1
        record.updated_at = datetime.utcnow()
        
        return record


class InventoryLockStore:
    def __init__(self):
        self._locks: Dict[str, Dict[str, InventoryLock]] = {}
    
    def lock(self, order_id: str, sku: str, quantity: int) -> bool:
        order_locks = self._locks.setdefault(order_id, {})
        
        if sku in order_locks and order_locks[sku].is_active:
            return False
        
        order_locks[sku] = InventoryLock(
            order_id=order_id,
            sku=sku,
            quantity=quantity
        )
        return True
    
    def release(self, order_id: str, sku: str) -> bool:
        order_locks = self._locks.get(order_id, {})
        if sku in order_locks:
            order_locks[sku].is_active = False
            return True
        return False
    
    def get_active_locks(self, order_id: str) -> Dict[str, InventoryLock]:
        order_locks = self._locks.get(order_id, {})
        return {sku: lock for sku, lock in order_locks.items() if lock.is_active}
    
    def has_active_lock(self, order_id: str, sku: str) -> bool:
        order_locks = self._locks.get(order_id, {})
        lock = order_locks.get(sku)
        return lock is not None and lock.is_active


class AuditStore:
    def __init__(self):
        self._records: list[AuditRecord] = []
    
    def record(
        self,
        event: str,
        entity_type: str,
        entity_id: str,
        version: int,
        idempotency_key: str,
        details: Optional[Dict[str, Any]] = None
    ) -> AuditRecord:
        record = AuditRecord(
            event=event,
            entity_type=entity_type,
            entity_id=entity_id,
            version=version,
            idempotency_key=idempotency_key,
            details=details
        )
        self._records.append(record)
        return record
    
    def get_by_entity(self, entity_type: str, entity_id: str) -> list[AuditRecord]:
        return [
            r for r in self._records 
            if r.entity_type == entity_type and r.entity_id == entity_id
        ]
    
    def get_by_idempotency_key(self, key: str) -> list[AuditRecord]:
        return [r for r in self._records if r.idempotency_key == key]


idempotency_store = IdempotencyStore()
inventory_store = InventoryLockStore()
audit_store = AuditStore()


def generate_idempotency_key(order_id: str) -> str:
    return f"alloc:{order_id}:{datetime.utcnow().strftime('%Y%m%d')}"


def allocate_order(payload: dict) -> dict:
    order_id = payload.get("order_id")
    if not order_id:
        return {"status": "error", "error": "order_id is required"}
    
    idempotency_key = payload.get("idempotency_key") or generate_idempotency_key(order_id)
    
    existing = idempotency_store.get(idempotency_key)
    
    if existing:
        if existing.status == IdempotencyStatus.COMPLETED:
            return {
                "status": "duplicate",
                "message": "Request already processed",
                "idempotency_key": idempotency_key,
                "original_result": existing.result,
                "version": existing.version
            }
        elif existing.status == IdempotencyStatus.PROCESSING:
            return {
                "status": "processing",
                "message": "Request is being processed",
                "idempotency_key": idempotency_key
            }
        elif existing.status == IdempotencyStatus.FAILED:
            idempotency_store.update_status(
                idempotency_key,
                IdempotencyStatus.PROCESSING,
                increment_version=True
            )
        elif existing.status == IdempotencyStatus.ROLLED_BACK:
            idempotency_store.update_status(
                idempotency_key,
                IdempotencyStatus.PROCESSING,
                increment_version=True
            )
    else:
        idempotency_store.create(idempotency_key, order_id)
        idempotency_store.update_status(idempotency_key, IdempotencyStatus.PROCESSING)
    
    current_record = idempotency_store.get(idempotency_key)
    current_version = current_record.version if current_record else 1
    
    audit_store.record(
        event="allocation_started",
        entity_type="order",
        entity_id=order_id,
        version=current_version,
        idempotency_key=idempotency_key,
        details={"action": "allocate"}
    )
    
    sku = payload.get("sku", "DEFAULT-SKU")
    quantity = payload.get("quantity", 1)
    
    if inventory_store.has_active_lock(order_id, sku):
        audit_store.record(
            event="allocation_skipped",
            entity_type="order",
            entity_id=order_id,
            version=current_version,
            idempotency_key=idempotency_key,
            details={"reason": "inventory_already_locked", "sku": sku}
        )
        
        result = {
            "status": "already_locked",
            "order_id": order_id,
            "idempotency_key": idempotency_key,
            "version": current_version,
            "message": "Inventory already locked for this order"
        }
        idempotency_store.update_status(
            idempotency_key,
            IdempotencyStatus.COMPLETED,
            result=result
        )
        return result
    
    lock_success = inventory_store.lock(order_id, sku, quantity)
    
    if lock_success:
        audit_store.record(
            event="inventory_locked",
            entity_type="inventory",
            entity_id=sku,
            version=current_version,
            idempotency_key=idempotency_key,
            details={"order_id": order_id, "quantity": quantity}
        )
        
        result = {
            "status": "queued",
            "order_id": order_id,
            "idempotency_key": idempotency_key,
            "version": current_version,
            "inventory_locked": True,
            "sku": sku,
            "quantity": quantity
        }
        idempotency_store.update_status(
            idempotency_key,
            IdempotencyStatus.COMPLETED,
            result=result
        )
        
        audit_store.record(
            event="allocation_completed",
            entity_type="order",
            entity_id=order_id,
            version=current_version,
            idempotency_key=idempotency_key,
            details={"inventory_locked": True}
        )
        
        return result
    else:
        error_msg = "Failed to lock inventory"
        audit_store.record(
            event="allocation_failed",
            entity_type="order",
            entity_id=order_id,
            version=current_version,
            idempotency_key=idempotency_key,
            details={"error": error_msg}
        )
        
        result = {
            "status": "failed",
            "order_id": order_id,
            "idempotency_key": idempotency_key,
            "version": current_version,
            "error": error_msg
        }
        idempotency_store.update_status(
            idempotency_key,
            IdempotencyStatus.FAILED,
            result=result,
            error=error_msg
        )
        return result


def rollback_allocation(payload: dict) -> dict:
    order_id = payload.get("order_id")
    if not order_id:
        return {"status": "error", "error": "order_id is required"}
    
    idempotency_key = payload.get("idempotency_key")
    if not idempotency_key:
        return {"status": "error", "error": "idempotency_key is required for rollback"}
    
    existing = idempotency_store.get(idempotency_key)
    if not existing:
        return {"status": "error", "error": "No allocation found for this idempotency_key"}
    
    if existing.status == IdempotencyStatus.ROLLED_BACK:
        return {
            "status": "already_rolled_back",
            "message": "Allocation already rolled back",
            "idempotency_key": idempotency_key,
            "version": existing.version
        }
    
    rollback_version = existing.version + 1
    
    idempotency_store.update_status(
        idempotency_key,
        IdempotencyStatus.PROCESSING,
        increment_version=False
    )
    
    audit_store.record(
        event="rollback_started",
        entity_type="order",
        entity_id=order_id,
        version=rollback_version,
        idempotency_key=idempotency_key,
        details={"original_version": existing.version}
    )
    
    sku = payload.get("sku", "DEFAULT-SKU")
    
    if inventory_store.has_active_lock(order_id, sku):
        inventory_store.release(order_id, sku)
        
        audit_store.record(
            event="inventory_released",
            entity_type="inventory",
            entity_id=sku,
            version=rollback_version,
            idempotency_key=idempotency_key,
            details={"order_id": order_id, "released_from_version": existing.version}
        )
    else:
        audit_store.record(
            event="rollback_skipped",
            entity_type="inventory",
            entity_id=sku,
            version=rollback_version,
            idempotency_key=idempotency_key,
            details={"reason": "no_active_lock_found", "order_id": order_id}
        )
    
    result = {
        "status": "rolled_back",
        "order_id": order_id,
        "idempotency_key": idempotency_key,
        "version": rollback_version,
        "original_version": existing.version,
        "inventory_released": True
    }
    
    idempotency_store.update_status(
        idempotency_key,
        IdempotencyStatus.ROLLED_BACK,
        result=result,
        increment_version=True
    )
    
    audit_store.record(
        event="rollback_completed",
        entity_type="order",
        entity_id=order_id,
        version=rollback_version,
        idempotency_key=idempotency_key,
        details={"inventory_released": True, "original_version": existing.version}
    )
    
    return result


def record_audit(event: str, entity_id: str, version: int = 1) -> dict:
    idempotency_key = f"audit:{entity_id}:{datetime.utcnow().timestamp()}"
    
    audit_store.record(
        event=event,
        entity_type="generic",
        entity_id=entity_id,
        version=version,
        idempotency_key=idempotency_key
    )
    
    return {
        "event": event,
        "entity_id": entity_id,
        "version": version,
        "idempotency_key": idempotency_key
    }
