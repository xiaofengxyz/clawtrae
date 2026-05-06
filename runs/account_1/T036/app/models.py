import datetime
from sqlalchemy import Column, String, Integer, DateTime, Text, JSON
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()


class DeadLetterTask(Base):
    __tablename__ = "deadletter_tasks"

    id = Column(String(64), primary_key=True, index=True)
    task_name = Column(String(255), nullable=False, index=True)
    task_args = Column(JSON, nullable=True)
    task_kwargs = Column(JSON, nullable=True)
    request_id = Column(String(64), nullable=True, index=True)
    error_type = Column(String(255), nullable=False, index=True)
    error_message = Column(Text, nullable=False)
    stack_trace = Column(Text, nullable=True)
    retry_count = Column(Integer, default=0)
    max_retries = Column(Integer, default=3)
    queue_name = Column(String(128), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow, nullable=False)
    status = Column(String(32), default="pending", index=True)
    metadata = Column(JSON, nullable=True)
