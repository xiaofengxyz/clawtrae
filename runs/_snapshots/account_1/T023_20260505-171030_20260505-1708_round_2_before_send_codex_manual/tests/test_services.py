import pytest
from app.services import (
    allocate_order,
    rollback_allocation,
    record_audit,
    IdempotencyStatus,
    idempotency_store,
    inventory_store,
    audit_store
)


class TestIdempotency:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_allocate_order_default_state(self):
        result = allocate_order({"order_id": "O-1"})
        assert result["status"] == "queued"
    
    def test_record_audit_version(self):
        result = record_audit("created", "O-1")
        assert result["version"] == 1
    
    def test_duplicate_allocation_returns_duplicate_status(self):
        payload = {
            "order_id": "O-100",
            "idempotency_key": "test-key-100",
            "sku": "SKU-100",
            "quantity": 2
        }
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        assert result1["inventory_locked"] == True
        
        result2 = allocate_order(payload)
        assert result2["status"] == "duplicate"
        assert result2["message"] == "Request already processed"
        assert result2["original_result"]["status"] == "queued"
    
    def test_duplicate_allocation_does_not_lock_inventory_again(self):
        payload = {
            "order_id": "O-101",
            "idempotency_key": "test-key-101",
            "sku": "SKU-101",
            "quantity": 3
        }
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        
        active_locks = inventory_store.get_active_locks("O-101")
        assert len(active_locks) == 1
        
        result2 = allocate_order(payload)
        assert result2["status"] == "duplicate"
        
        active_locks_after = inventory_store.get_active_locks("O-101")
        assert len(active_locks_after) == 1
    
    def test_failed_allocation_can_be_retried(self):
        payload = {
            "order_id": "O-102",
            "idempotency_key": "test-key-102",
            "sku": "SKU-102",
            "quantity": 1
        }
        
        result1 = allocate_order(payload)
        assert result1["status"] == "queued"
        
        inventory_store.release("O-102", "SKU-102")
        
        idempotency_record = idempotency_store.get("test-key-102")
        idempotency_record.status = IdempotencyStatus.FAILED
        
        result2 = allocate_order(payload)
        assert result2["status"] == "queued"
        assert result2["version"] == 2


class TestInventoryLocking:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_inventory_lock_is_atomic(self):
        assert inventory_store.has_active_lock("O-200", "SKU-200") == False
        
        lock_success = inventory_store.lock("O-200", "SKU-200", 5)
        assert lock_success == True
        assert inventory_store.has_active_lock("O-200", "SKU-200") == True
        
        lock_again = inventory_store.lock("O-200", "SKU-200", 5)
        assert lock_again == False
    
    def test_allocate_checks_existing_lock(self):
        inventory_store.lock("O-201", "SKU-201", 2)
        
        payload = {
            "order_id": "O-201",
            "idempotency_key": "test-key-201",
            "sku": "SKU-201",
            "quantity": 2
        }
        
        result = allocate_order(payload)
        assert result["status"] == "already_locked"
        assert result["message"] == "Inventory already locked for this order"


class TestAuditVersioning:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_rollback_uses_correct_version(self):
        allocate_payload = {
            "order_id": "O-300",
            "idempotency_key": "test-key-300",
            "sku": "SKU-300",
            "quantity": 1
        }
        
        allocate_result = allocate_order(allocate_payload)
        allocate_version = allocate_result["version"]
        assert allocate_version == 1
        
        rollback_payload = {
            "order_id": "O-300",
            "idempotency_key": "test-key-300",
            "sku": "SKU-300"
        }
        
        rollback_result = rollback_allocation(rollback_payload)
        assert rollback_result["status"] == "rolled_back"
        assert rollback_result["version"] == 2
        assert rollback_result["original_version"] == 1
    
    def test_audit_records_have_correct_versions(self):
        allocate_payload = {
            "order_id": "O-301",
            "idempotency_key": "test-key-301",
            "sku": "SKU-301",
            "quantity": 2
        }
        
        allocate_order(allocate_payload)
        
        rollback_payload = {
            "order_id": "O-301",
            "idempotency_key": "test-key-301",
            "sku": "SKU-301"
        }
        
        rollback_allocation(rollback_payload)
        
        audit_records = audit_store.get_by_idempotency_key("test-key-301")
        
        allocate_events = [r for r in audit_records if "allocation" in r.event or "inventory_locked" in r.event]
        rollback_events = [r for r in audit_records if "rollback" in r.event or "inventory_released" in r.event]
        
        for event in allocate_events:
            assert event.version == 1, f"Event {event.event} should have version 1, got {event.version}"
        
        for event in rollback_events:
            assert event.version == 2, f"Event {event.event} should have version 2, got {event.version}"
    
    def test_rollback_audit_references_original_version(self):
        allocate_payload = {
            "order_id": "O-302",
            "idempotency_key": "test-key-302",
            "sku": "SKU-302",
            "quantity": 3
        }
        
        allocate_order(allocate_payload)
        
        rollback_payload = {
            "order_id": "O-302",
            "idempotency_key": "test-key-302",
            "sku": "SKU-302"
        }
        
        rollback_allocation(rollback_payload)
        
        audit_records = audit_store.get_by_idempotency_key("test-key-302")
        
        inventory_released = [r for r in audit_records if r.event == "inventory_released"]
        assert len(inventory_released) == 1
        
        released_record = inventory_released[0]
        assert released_record.details is not None
        assert released_record.details.get("released_from_version") == 1


class TestRollbackIdempotency:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_duplicate_rollback_returns_already_rolled_back(self):
        allocate_payload = {
            "order_id": "O-400",
            "idempotency_key": "test-key-400",
            "sku": "SKU-400",
            "quantity": 1
        }
        
        allocate_order(allocate_payload)
        
        rollback_payload = {
            "order_id": "O-400",
            "idempotency_key": "test-key-400",
            "sku": "SKU-400"
        }
        
        result1 = rollback_allocation(rollback_payload)
        assert result1["status"] == "rolled_back"
        
        result2 = rollback_allocation(rollback_payload)
        assert result2["status"] == "already_rolled_back"
        assert result2["message"] == "Allocation already rolled back"


class TestBackwardCompatibility:
    def setup_method(self):
        idempotency_store._records.clear()
        inventory_store._locks.clear()
        audit_store._records.clear()
    
    def test_allocate_without_idempotency_key_still_works(self):
        result = allocate_order({"order_id": "O-500"})
        assert result["status"] == "queued"
        assert "idempotency_key" in result
    
    def test_allocate_with_minimal_payload(self):
        result = allocate_order({"order_id": "O-501"})
        assert result["status"] == "queued"
        assert result["order_id"] == "O-501"
    
    def test_record_audit_backward_compatible(self):
        result = record_audit("test_event", "entity-123")
        assert result["event"] == "test_event"
        assert result["entity_id"] == "entity-123"
        assert result["version"] == 1
    
    def test_record_audit_with_custom_version(self):
        result = record_audit("test_event", "entity-456", version=5)
        assert result["version"] == 5
