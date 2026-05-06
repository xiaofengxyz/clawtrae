import logging
from celery import Celery
from celery.utils.log import get_task_logger

from app.core.config import settings


logger = get_task_logger(__name__)


celery_app = Celery(
    "real_time_data_tasks",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
)


celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Shanghai",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=30,
    task_soft_time_limit=20,
    worker_prefetch_multiplier=1,
    task_acks_late=True,
)


celery_app.autodiscover_tasks(["app.tasks"])


@celery_app.task(bind=True, name="tasks.health_check")
def health_check(self):
    return {
        "status": "ok",
        "celery_worker": "running",
        "REAL_TIME_DATA_ENABLED": settings.REAL_TIME_DATA_ENABLED,
        "REAL_TIME_DATA_SOURCE": settings.REAL_TIME_DATA_SOURCE,
    }
