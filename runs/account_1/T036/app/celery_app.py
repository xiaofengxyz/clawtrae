import traceback
import uuid
from typing import Any, Callable, Dict, Optional, Tuple
from celery import Celery
from celery.signals import task_failure, task_retry, task_success
import structlog

from .celery_config import CeleryConfig, get_retry_strategy
from .database import SessionLocal
from .models import DeadLetterTask

app = Celery("meridian-core-api")
app.config_from_object(CeleryConfig)

logger = structlog.get_logger()


def get_request_id(kwargs: Dict[str, Any]) -> Optional[str]:
    return kwargs.get("request_id") or kwargs.get("context", {}).get("request_id")


def classify_error(exc: Exception) -> str:
    if isinstance(exc, (ConnectionError, TimeoutError)):
        return "transient"
    elif isinstance(exc, (ValueError,)):
        return "business"
    elif isinstance(exc, (TypeError, NotImplementedError)):
        return "fatal"
    return "transient"


def write_deadletter(
    task_id: str,
    task_name: str,
    args: Tuple,
    kwargs: Dict,
    exc: Exception,
    retry_count: int,
    max_retries: int,
    queue_name: Optional[str] = None,
    classified_error_type: Optional[str] = None,
):
    request_id = get_request_id(kwargs)
    
    try:
        db = SessionLocal()
        deadletter = DeadLetterTask(
            id=task_id,
            task_name=task_name,
            task_args=list(args),
            task_kwargs=kwargs,
            request_id=request_id,
            error_type=classified_error_type or classify_error(exc),
            error_message=str(exc),
            stack_trace=traceback.format_exc(),
            retry_count=retry_count,
            max_retries=max_retries,
            queue_name=queue_name,
            status="pending",
            metadata={"original_exception_type": type(exc).__name__},
        )
        db.add(deadletter)
        db.commit()
        db.close()
        
        logger.error(
            "Task written to deadletter",
            task_id=task_id,
            task_name=task_name,
            request_id=request_id,
            error_type=classified_error_type or classify_error(exc),
            original_exception_type=type(exc).__name__,
            error_message=str(exc),
        )
    except Exception as db_exc:
        logger.error(
            "Failed to write deadletter",
            task_id=task_id,
            error=str(db_exc),
        )


def base_task(
    error_type: str = "transient",
    max_retries: Optional[int] = None,
    retry_delay: Optional[int] = None,
    queue: str = "default",
):
    strategy = get_retry_strategy(error_type)
    max_retries_val = max_retries if max_retries is not None else strategy["max_retries"]
    retry_delay_val = retry_delay if retry_delay is not None else strategy["retry_delay"]
    backoff = strategy["backoff"]
    
    def decorator(func: Callable) -> Callable:
        @app.task(bind=True, max_retries=max_retries_val, queue=queue)
        def wrapper(self, *args, **kwargs):
            request_id = kwargs.get("request_id") or str(uuid.uuid4())
            log = logger.bind(task_id=self.request.id, task_name=self.name, request_id=request_id)
            
            try:
                log.info("Task started")
                result = func(*args, **kwargs)
                log.info("Task succeeded")
                return result
            except Exception as exc:
                error_class = classify_error(exc)
                current_retry = self.request.retries
                
                log.error(
                    "Task failed",
                    error_type=error_class,
                    error=type(exc).__name__,
                    message=str(exc),
                    retry_count=current_retry,
                    max_retries=max_retries_val,
                    stack_trace=traceback.format_exc(),
                )
                
                if error_class != "fatal" and current_retry < max_retries_val:
                    countdown = retry_delay_val * (backoff ** current_retry)
                    log.info("Retrying task", countdown=countdown)
                    retry_kwargs = kwargs.copy()
                    retry_kwargs["request_id"] = request_id
                    raise self.retry(exc=exc, countdown=countdown, kwargs=retry_kwargs)
                
                log.error("Max retries exceeded, writing to deadletter")
                write_deadletter(
                    task_id=self.request.id,
                    task_name=self.name,
                    args=args,
                    kwargs=kwargs,
                    exc=exc,
                    retry_count=current_retry,
                    max_retries=max_retries_val,
                    queue_name=queue,
                    classified_error_type=error_class,
                )
                raise
        
        return wrapper
    
    return decorator


@task_failure.connect
def on_task_failure(sender, task_id, exception, args, kwargs, einfo, **other_kwargs):
    request_id = get_request_id(kwargs)
    logger.error(
        "Task failure signal received",
        task_id=task_id,
        task_name=sender.name,
        request_id=request_id,
        error=type(exception).__name__,
        message=str(exception),
    )


@task_retry.connect
def on_task_retry(sender, request, reason, einfo, **other_kwargs):
    request_id = get_request_id(request.kwargs)
    logger.warning(
        "Task retry signal received",
        task_id=request.id,
        task_name=sender.name,
        request_id=request_id,
        retry_count=request.retries,
        reason=str(reason),
    )


@task_success.connect
def on_task_success(sender, result, **other_kwargs):
    pass
