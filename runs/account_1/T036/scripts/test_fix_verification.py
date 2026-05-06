#!/usr/bin/env python3
import sys
import os
import uuid
import traceback

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal, init_db
from app.models import DeadLetterTask
from app.celery_app import classify_error, write_deadletter


def print_header(text):
    print("\n" + "=" * 80)
    print(f"  {text}")
    print("=" * 80)


def test_request_id_persistence_in_retry():
    print_header("Test 1: Request ID Persistence in Retry")
    print("\nChecking the retry logic in celery_app.py...")
    
    # Read the file to verify the fix
    with open("app/celery_app.py", "r") as f:
        content = f.read()
    
    # Check if retry_kwargs is set with request_id
    has_retry_kwargs = "retry_kwargs = kwargs.copy()" in content
    has_request_id_in_retry = "retry_kwargs[\"request_id\"] = request_id" in content
    has_kwargs_in_retry_call = "kwargs=retry_kwargs" in content
    
    print(f"✓ retry_kwargs created: {has_retry_kwargs}")
    print(f"✓ request_id added to retry_kwargs: {has_request_id_in_retry}")
    print(f"✓ retry_kwargs passed to self.retry: {has_kwargs_in_retry_call}")
    
    return has_retry_kwargs and has_request_id_in_retry and has_kwargs_in_retry_call


def test_deadletter_has_classified_error_type():
    print_header("Test 2: Deadletter has Classified Error Type")
    print("\nTesting deadletter creation with classified error type...")
    
    init_db()
    
    request_id = str(uuid.uuid4())
    task_id = str(uuid.uuid4())
    
    # Test with transient error
    try:
        raise ConnectionError("Test connection error")
    except Exception as exc:
        write_deadletter(
            task_id=task_id,
            task_name="test.task.transient",
            args=(),
            kwargs={"request_id": request_id},
            exc=exc,
            retry_count=3,
            max_retries=3,
            queue_name="orders",
            classified_error_type="transient",
        )
    
    db = SessionLocal()
    deadletter = db.query(DeadLetterTask).filter(DeadLetterTask.id == task_id).first()
    
    passed = False
    if deadletter:
        print(f"✓ Deadletter found for transient error")
        print(f"  - request_id: {deadletter.request_id}")
        print(f"  - error_type (classified): {deadletter.error_type}")
        print(f"  - metadata: {deadletter.metadata}")
        
        if deadletter.error_type == "transient":
            passed = True
            print("✓ error_type is correctly set to 'transient'")
            
        if deadletter.metadata and "original_exception_type" in deadletter.metadata:
            print(f"✓ Original exception type saved: {deadletter.metadata['original_exception_type']}")
    
    db.close()
    return passed


def test_deadletter_metadata_has_original_exception():
    print_header("Test 3: Deadletter Metadata Has Original Exception Type")
    print("\nTesting metadata field...")
    
    request_id = str(uuid.uuid4())
    task_id = str(uuid.uuid4())
    
    try:
        raise ValueError("Test business error")
    except Exception as exc:
        write_deadletter(
            task_id=task_id,
            task_name="test.task.business",
            args=(),
            kwargs={"request_id": request_id},
            exc=exc,
            retry_count=1,
            max_retries=1,
            queue_name="orders",
            classified_error_type="business",
        )
    
    db = SessionLocal()
    deadletter = db.query(DeadLetterTask).filter(DeadLetterTask.id == task_id).first()
    
    passed = False
    if deadletter and deadletter.metadata:
        if "original_exception_type" in deadletter.metadata:
            print(f"✓ Original exception type in metadata: {deadletter.metadata['original_exception_type']}")
            if deadletter.metadata["original_exception_type"] == "ValueError":
                passed = True
                print("✓ Correct original exception type saved")
    
    db.close()
    return passed


def main():
    print_header("Verification of Fixed Issues")
    print("\n1. 重试任务没有复用幂等键 (Request ID not reused on retry)")
    print("2. 死信记录缺少原始错误类型 (Deadletter missing original error type)")
    
    results = []
    results.append(("Request ID Persistence in Retry", test_request_id_persistence_in_retry()))
    results.append(("Deadletter has Classified Error Type", test_deadletter_has_classified_error_type()))
    results.append(("Deadletter Metadata Has Original Exception", test_deadletter_metadata_has_original_exception()))
    
    print_header("Verification Results")
    all_passed = True
    for name, passed in results:
        status = "✓ PASSED" if passed else "✗ FAILED"
        print(f"{status}: {name}")
        if not passed:
            all_passed = False
    
    print("\n" + "=" * 80)
    if all_passed:
        print("  ✓ All fixes verified successfully!")
    else:
        print("  ✗ Some verification checks failed")
    print("=" * 80)
    
    print("\n验证方式说明：")
    print("1. 手动检查代码变更：查看 app/celery_app.py 的修改")
    print("2. 运行验证脚本：python scripts/test_fix_verification.py")
    print("3. 集成测试：启动 Celery worker 并提交失败任务，检查死信记录")
    
    return all_passed


if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)

