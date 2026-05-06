from typing import List, Dict
from datetime import datetime


_audit_logs: List[Dict] = []


def record_audit(event: str, entity_id: str, metadata: dict, success: bool = True) -> dict:
    """记录审计日志"""
    audit_log = {
        "event": event,
        "entity_id": entity_id,
        "metadata": metadata,
        "success": success,
        "timestamp": datetime.now().isoformat(),
        "version": len(_audit_logs) + 1
    }
    _audit_logs.append(audit_log)
    return audit_log


def record_audit_simple(event: str, entity_id: str) -> dict:
    """简单审计记录（向后兼容）"""
    return record_audit(event, entity_id, {})


def get_audit_logs() -> List[Dict]:
    """获取所有审计日志（仅用于测试）"""
    return _audit_logs


def clear_audit_logs() -> None:
    """清空审计日志（仅用于测试）"""
    _audit_logs.clear()
