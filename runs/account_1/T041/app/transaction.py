import threading
from functools import wraps
from typing import Callable, Any


_reservation_lock = threading.Lock()


def transactional(func: Callable) -> Callable:
    """事务装饰器，确保操作的原子性"""
    @wraps(func)
    def wrapper(*args, **kwargs) -> Any:
        with _reservation_lock:
            return func(*args, **kwargs)
    return wrapper
