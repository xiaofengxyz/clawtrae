import os
from typing import Any, Dict


class CeleryConfig:
    broker_url = os.environ.get("CELERY_BROKER_URL", "redis://localhost:6379/0")
    result_backend = os.environ.get("CELERY_RESULT_BACKEND", "redis://localhost:6379/1")
    
    task_serializer = "json"
    result_serializer = "json"
    accept_content = ["json"]
    timezone = "Asia/Shanghai"
    enable_utc = True
    
    task_track_started = True
    task_time_limit = 30 * 60
    task_soft_time_limit = 25 * 60
    worker_prefetch_multiplier = 1
    worker_max_tasks_per_child = 1000
    
    task_default_retry_delay = 60
    task_default_max_retries = 3
    task_default_rate_limit = "100/m"
    
    task_queues = {
        "default": {"exchange": "default", "routing_key": "default"},
        "orders": {"exchange": "orders", "routing_key": "orders"},
        "inventory": {"exchange": "inventory", "routing_key": "inventory"},
        "audit": {"exchange": "audit", "routing_key": "audit"},
        "deadletter": {"exchange": "deadletter", "routing_key": "deadletter"},
    }
    
    task_routes = {
        "app.tasks.allocate_order_task": {"queue": "orders"},
        "app.tasks.record_audit_task": {"queue": "audit"},
    }
    
    broker_transport_options = {
        "max_retries": 3,
        "interval_start": 0,
        "interval_step": 0.2,
        "interval_max": 0.5,
    }


RETRY_STRATEGIES: Dict[str, Dict[str, Any]] = {
    "transient": {
        "max_retries": 3,
        "retry_delay": 60,
        "backoff": 2,
        "exceptions": (ConnectionError, TimeoutError),
    },
    "business": {
        "max_retries": 1,
        "retry_delay": 300,
        "backoff": 1,
        "exceptions": (ValueError,),
    },
    "fatal": {
        "max_retries": 0,
        "retry_delay": 0,
        "backoff": 1,
        "exceptions": (TypeError, NotImplementedError),
    },
}


def get_retry_strategy(error_type: str = "transient") -> Dict[str, Any]:
    return RETRY_STRATEGIES.get(error_type, RETRY_STRATEGIES["transient"])
