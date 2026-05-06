print("Test script running...")
import sys
print(f"Python version: {sys.version}")

try:
    import app.celery_app
    print("✓ app.celery_app imported successfully")
    
    from app.celery_app import base_task, write_deadletter
    print("✓ Functions imported")
    
    import app.models
    print("✓ app.models imported")
    
    from app.database import init_db
    print("✓ init_db imported")
    
    init_db()
    print("✓ Database initialized")
    
except Exception as e:
    print(f"✗ Error: {e}")
    import traceback
    traceback.print_exc()

print("\nDone.")

