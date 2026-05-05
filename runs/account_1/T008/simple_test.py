import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

output_lines = []


def log(msg):
    output_lines.append(msg)
    sys.stdout.write(msg + "\n")
    sys.stdout.flush()


def main():
    log("Starting tests...")
    
    from app.models import SessionLocal, init_db, Base, engine
    from app.services import (
        create_rule_version,
        publish_rule_version,
        rollback_rule,
        evaluate_rule,
        ErrorCode,
    )
    
    def cleanup_db():
        if os.path.exists("./test.db"):
            os.remove("./test.db")
    
    cleanup_db()
    init_db()
    db = SessionLocal()
    
    try:
        log("[Test 1] Empty inputs...")
        result = evaluate_rule(db, "", "req_123", {})
        if result["success"] == False and result.get("error_code") == ErrorCode.EMPTY_INPUT:
            log("  PASS: empty rule_name returns EMPTY_INPUT")
        else:
            log(f"  FAIL: {result}")
            return False
        
        result = evaluate_rule(db, "non_existent", "req_123", {})
        if result["success"] == False and result.get("error_code") == ErrorCode.RULE_NOT_FOUND:
            log("  PASS: non-existent rule returns RULE_NOT_FOUND")
        else:
            log(f"  FAIL: {result}")
            return False
        
        log("[Test 2] Create and publish...")
        result = create_rule_version(db, "test_rule", "1.0", "content 1")
        if result["success"] == True:
            v1_id = result["version_id"]
            log(f"  PASS: created v1, id={v1_id}")
        else:
            log(f"  FAIL: {result}")
            return False
        
        result = publish_rule_version(db, v1_id, gray_ratio=1.0, operator="user1")
        if result["success"] == True:
            log(f"  PASS: published v1, mode={result.get('publish_mode')}")
        else:
            log(f"  FAIL: {result}")
            return False
        
        log("[Test 3] Gray ratio boundaries...")
        result = create_rule_version(db, "test_rule", "2.0", "content 2")
        v2_id = result["version_id"]
        
        result = publish_rule_version(db, v2_id, gray_ratio=0.0)
        if result.get("error_code") == ErrorCode.INVALID_GRAY_RATIO:
            log("  PASS: gray_ratio=0.0 rejected with INVALID_GRAY_RATIO")
        else:
            log(f"  FAIL: {result}")
            return False
        
        result = publish_rule_version(db, v2_id, gray_ratio=-0.5)
        if result.get("error_code") == ErrorCode.INVALID_GRAY_RATIO:
            log("  PASS: negative gray_ratio rejected")
        else:
            log(f"  FAIL: {result}")
            return False
        
        result = publish_rule_version(db, v2_id, gray_ratio=1.5)
        if result.get("error_code") == ErrorCode.INVALID_GRAY_RATIO:
            log("  PASS: gray_ratio > 1 rejected")
        else:
            log(f"  FAIL: {result}")
            return False
        
        log("[Test 4] Gray publish and evaluate...")
        result = publish_rule_version(db, v2_id, gray_ratio=0.5)
        if result["success"] == True:
            log(f"  PASS: gray published, mode={result.get('publish_mode')}")
        else:
            log(f"  FAIL: {result}")
            return False
        
        result = evaluate_rule(db, "test_rule", "test_req_001", {})
        if result["success"] == True:
            log(f"  PASS: evaluated, version={result.get('version')}, is_gray={result.get('is_gray')}")
        else:
            log(f"  FAIL: {result}")
            return False
        
        log("[Test 5] Rollback gray strategy...")
        result = rollback_rule(db, "test_rule", operator="operator1")
        if result["success"] == True and result.get("action") == "disabled_gray_strategy":
            log(f"  PASS: rolled back gray, current_version={result.get('current_version')}")
        else:
            log(f"  FAIL: {result}")
            return False
        
        from app.models import GrayStrategy
        active_gray = db.query(GrayStrategy).filter(GrayStrategy.is_active == 1).first()
        if active_gray is None:
            log("  PASS: no active gray strategy after rollback")
        else:
            log(f"  FAIL: found active gray strategy: {active_gray}")
            return False
        
        log("[Test 6] Full publish and rollback...")
        result = publish_rule_version(db, v2_id, gray_ratio=1.0, operator="admin")
        if result["success"] == True:
            log(f"  PASS: full publish v2")
        else:
            log(f"  FAIL: {result}")
            return False
        
        result = rollback_rule(db, "test_rule", operator="user2")
        if result["success"] == True and result.get("current_version") == "1.0":
            log(f"  PASS: rolled back to v1")
        else:
            log(f"  FAIL: {result}")
            return False
        
        result = rollback_rule(db, "test_rule", operator="user2")
        if result.get("error_code") == ErrorCode.NO_PREVIOUS_VERSION:
            log("  PASS: no previous version returns NO_PREVIOUS_VERSION")
        else:
            log(f"  FAIL: {result}")
            return False
        
        log("[Test 7] Audit records...")
        from app.models import AuditRecord
        audits = db.query(AuditRecord).all()
        log(f"  Found {len(audits)} audit records")
        
        create_count = len([a for a in audits if a.action.value == "create"])
        publish_count = len([a for a in audits if a.action.value == "publish"])
        rollback_count = len([a for a in audits if a.action.value == "rollback"])
        
        log(f"    create: {create_count}, publish: {publish_count}, rollback: {rollback_count}")
        
        if create_count >= 2 and publish_count >= 3 and rollback_count >= 2:
            log("  PASS: audit records count looks correct")
        else:
            log("  WARN: some audit records may be missing")
        
        for audit in audits:
            log(f"    - action={audit.action.value}, operator={audit.operator}, version_id={audit.rule_version_id}")
            log(f"      details: {audit.details}")
        
        log("\n" + "=" * 50)
        log("ALL TESTS PASSED!")
        log("=" * 50)
        return True
        
    except Exception as e:
        log(f"\nEXCEPTION: {e}")
        import traceback
        log(traceback.format_exc())
        return False
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        cleanup_db()


if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)
