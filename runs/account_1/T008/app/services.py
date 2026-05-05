import hashlib
import logging
import random
from typing import Optional, Tuple
from enum import Enum

from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from app.models import (
    AuditAction,
    AuditRecord,
    GrayStrategy,
    HitRecord,
    RuleStatus,
    RuleVersion,
)

logger = logging.getLogger(__name__)


class ErrorCode(str, Enum):
    SUCCESS = "success"
    EMPTY_INPUT = "empty_input"
    RULE_NOT_FOUND = "rule_not_found"
    VERSION_NOT_FOUND = "version_not_found"
    INVALID_GRAY_RATIO = "invalid_gray_ratio"
    NO_PREVIOUS_VERSION = "no_previous_version"
    NO_STABLE_VERSION = "no_stable_version"
    DATABASE_ERROR = "database_error"
    OPERATION_FAILED = "operation_failed"


def build_response(success: bool, **kwargs) -> dict:
    response = {"success": success}
    if "error_code" in kwargs:
        response["error_code"] = kwargs.pop("error_code")
    if "message" in kwargs:
        response["message"] = kwargs.pop("message")
    response.update(kwargs)
    return response


def validate_non_empty(value: str, param_name: str) -> Tuple[bool, Optional[str]]:
    if value is None or (isinstance(value, str) and value.strip() == ""):
        return False, f"{param_name} cannot be empty"
    return True, None


def calculate_state(payload: dict) -> dict:
    return {"state": "draft", **payload}


def should_hit_new_version(request_id: str, gray_ratio: float) -> bool:
    """
    灰度流量分配逻辑
    根据请求ID的哈希值和灰度比例，决定是否命中新版本
    """
    if gray_ratio <= 0.0:
        return False
    
    if gray_ratio >= 1.0:
        return True
    
    hash_val = int(hashlib.md5(request_id.encode()).hexdigest()[:8], 16)
    normalized = hash_val / 0xFFFFFFFF
    
    return normalized < gray_ratio


def get_active_rule_versions(db: Session, rule_name: str) -> Tuple[Optional[RuleVersion], Optional[RuleVersion]]:
    """
    获取当前活跃的规则版本（稳定版本和灰度版本）
    """
    published = db.query(RuleVersion).filter(
        RuleVersion.rule_name == rule_name,
        RuleVersion.status == RuleStatus.PUBLISHED
    ).order_by(RuleVersion.created_at.desc()).first()
    
    gray_strategy = db.query(GrayStrategy).join(
        RuleVersion, GrayStrategy.rule_version_id == RuleVersion.id
    ).filter(
        RuleVersion.rule_name == rule_name,
        GrayStrategy.is_active == 1
    ).first()
    
    gray_version = None
    if gray_strategy:
        gray_version = db.query(RuleVersion).filter(
            RuleVersion.id == gray_strategy.rule_version_id,
            RuleVersion.rule_name == rule_name
        ).first()
    
    return published, gray_version


def evaluate_rule(db: Session, rule_name: str, request_id: str, request_data: dict) -> dict:
    """
    评估规则，返回命中结果
    根据灰度策略决定使用稳定版本还是灰度版本
    """
    try:
        valid, msg = validate_non_empty(rule_name, "rule_name")
        if not valid:
            return build_response(
                False,
                hit=False,
                error_code=ErrorCode.EMPTY_INPUT,
                message=msg
            )
        
        valid, msg = validate_non_empty(request_id, "request_id")
        if not valid:
            return build_response(
                False,
                hit=False,
                error_code=ErrorCode.EMPTY_INPUT,
                message=msg
            )
        
        stable_version, gray_version = get_active_rule_versions(db, rule_name)
        
        use_gray = False
        selected_version = stable_version
        gray_ratio_used = 0.0
        gray_strategy_used = None
        
        if gray_version:
            gray_strategy = db.query(GrayStrategy).filter(
                GrayStrategy.rule_version_id == gray_version.id,
                GrayStrategy.is_active == 1
            ).first()
            
            if gray_strategy:
                gray_strategy_used = gray_strategy
                gray_ratio_used = gray_strategy.gray_ratio
                use_gray = should_hit_new_version(request_id, gray_strategy.gray_ratio)
                if use_gray:
                    selected_version = gray_version
        
        if not selected_version:
            logger.warning(f"Rule evaluation failed: no active version found for rule_name={rule_name}")
            return build_response(
                False,
                hit=False,
                error_code=ErrorCode.RULE_NOT_FOUND,
                message=f"No active rule version found for rule: {rule_name}",
                rule_name=rule_name
            )
        
        hit_result = "pass" if random.random() > 0.5 else "block"
        
        hit_record = HitRecord(
            request_id=request_id,
            rule_version_id=selected_version.id,
            is_new_version=1 if use_gray else 0,
            hit_result=hit_result
        )
        db.add(hit_record)
        db.commit()
        db.refresh(hit_record)
        
        result = {
            "hit": True,
            "version_id": selected_version.id,
            "version": selected_version.version,
            "is_gray": use_gray,
            "result": hit_result,
            "stable_version": {
                "id": stable_version.id if stable_version else None,
                "version": stable_version.version if stable_version else None
            }
        }
        
        if use_gray:
            result["gray_strategy"] = {
                "gray_ratio": gray_ratio_used,
                "strategy_id": gray_strategy_used.id if gray_strategy_used else None
            }
        
        logger.info(
            f"Rule evaluated: rule_name={rule_name}, request_id={request_id}, "
            f"version={selected_version.version}, is_gray={use_gray}, result={hit_result}"
        )
        
        return build_response(True, **result)
        
    except SQLAlchemyError as e:
        logger.error(f"Database error during rule evaluation: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            hit=False,
            error_code=ErrorCode.DATABASE_ERROR,
            message="Database error occurred during rule evaluation",
            details=str(e)
        )
    except Exception as e:
        logger.error(f"Unexpected error during rule evaluation: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            hit=False,
            error_code=ErrorCode.OPERATION_FAILED,
            message="Unexpected error occurred",
            details=str(e)
        )


def rollback_rule(db: Session, rule_name: str, operator: str = "system") -> dict:
    """
    回滚规则到上一个版本
    审计记录关联回滚后生效的版本
    """
    try:
        valid, msg = validate_non_empty(rule_name, "rule_name")
        if not valid:
            return build_response(
                False,
                error_code=ErrorCode.EMPTY_INPUT,
                message=msg
            )
        
        operator = operator.strip() if operator else "system"
        
        active_gray_strategy = db.query(GrayStrategy).join(
            RuleVersion, GrayStrategy.rule_version_id == RuleVersion.id
        ).filter(
            RuleVersion.rule_name == rule_name,
            GrayStrategy.is_active == 1
        ).first()
        
        gray_version = None
        if active_gray_strategy:
            gray_version = db.query(RuleVersion).filter(
                RuleVersion.id == active_gray_strategy.rule_version_id
            ).first()
        
        current_published = db.query(RuleVersion).filter(
            RuleVersion.rule_name == rule_name,
            RuleVersion.status == RuleStatus.PUBLISHED
        ).order_by(RuleVersion.created_at.desc()).first()
        
        if active_gray_strategy:
            active_gray_strategy.is_active = 0
            
            if current_published:
                audit_record = AuditRecord(
                    rule_version_id=current_published.id,
                    action=AuditAction.ROLLBACK,
                    operator=operator,
                    details=f"Rolled back from gray version {gray_version.version if gray_version else 'unknown'} to stable version {current_published.version}"
                )
                db.add(audit_record)
                db.commit()
                
                logger.info(
                    f"Rollback completed: disabled gray strategy for rule={rule_name}, "
                    f"operator={operator}, returned to version {current_published.version}"
                )
                
                return build_response(
                    True,
                    current_version_id=current_published.id,
                    current_version=current_published.version,
                    rolled_back_from=f"gray version {gray_version.version if gray_version else 'unknown'}",
                    action="disabled_gray_strategy",
                    gray_version_info={
                        "id": gray_version.id if gray_version else None,
                        "version": gray_version.version if gray_version else None
                    }
                )
            else:
                db.commit()
                logger.warning(
                    f"Rollback failed: gray strategy disabled but no stable version for rule={rule_name}"
                )
                return build_response(
                    False,
                    error_code=ErrorCode.NO_STABLE_VERSION,
                    message="No published stable version to rollback to",
                    rule_name=rule_name
                )
        
        if not current_published:
            logger.warning(f"Rollback failed: no published version for rule={rule_name}")
            return build_response(
                False,
                error_code=ErrorCode.RULE_NOT_FOUND,
                message=f"No published version to rollback from for rule: {rule_name}",
                rule_name=rule_name
            )
        
        all_non_draft_versions = db.query(RuleVersion).filter(
            RuleVersion.rule_name == rule_name,
            RuleVersion.status != RuleStatus.DRAFT
        ).order_by(RuleVersion.id.desc()).all()
        
        previous_version = None
        found_current = False
        for version in all_non_draft_versions:
            if version.id == current_published.id:
                found_current = True
                continue
            if found_current:
                previous_version = version
                break
        
        if not previous_version:
            logger.warning(f"Rollback failed: no previous version for rule={rule_name}, current={current_published.version}")
            return build_response(
                False,
                error_code=ErrorCode.NO_PREVIOUS_VERSION,
                message="No previous version to rollback to",
                rule_name=rule_name,
                current_version=current_published.version
            )
        
        current_published.status = RuleStatus.DEPRECATED
        previous_version.status = RuleStatus.PUBLISHED
        
        audit_record = AuditRecord(
            rule_version_id=previous_version.id,
            action=AuditAction.ROLLBACK,
            operator=operator,
            details=f"Rolled back from version {current_published.version} to {previous_version.version}"
        )
        db.add(audit_record)
        
        db.commit()
        db.refresh(current_published)
        db.refresh(previous_version)
        
        logger.info(
            f"Rollback completed: rule={rule_name}, rolled back from {current_published.version} to {previous_version.version}, "
            f"operator={operator}"
        )
        
        return build_response(
            True,
            current_version_id=previous_version.id,
            current_version=previous_version.version,
            rolled_back_from=current_published.version,
            action="rolled_back_stable_version",
            deprecated_version={
                "id": current_published.id,
                "version": current_published.version,
                "status": current_published.status.value
            }
        )
        
    except SQLAlchemyError as e:
        logger.error(f"Database error during rollback: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            error_code=ErrorCode.DATABASE_ERROR,
            message="Database error occurred during rollback",
            details=str(e)
        )
    except Exception as e:
        logger.error(f"Unexpected error during rollback: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            error_code=ErrorCode.OPERATION_FAILED,
            message="Unexpected error occurred during rollback",
            details=str(e)
        )


def create_rule_version(db: Session, rule_name: str, version: str, content: str) -> dict:
    """
    创建规则版本
    返回详细的响应信息，包含错误码和消息
    """
    try:
        valid, msg = validate_non_empty(rule_name, "rule_name")
        if not valid:
            return build_response(
                False,
                error_code=ErrorCode.EMPTY_INPUT,
                message=msg
            )
        
        valid, msg = validate_non_empty(version, "version")
        if not valid:
            return build_response(
                False,
                error_code=ErrorCode.EMPTY_INPUT,
                message=msg
            )
        
        if content is None or content.strip() == "":
            return build_response(
                False,
                error_code=ErrorCode.EMPTY_INPUT,
                message="content cannot be empty"
            )
        
        existing = db.query(RuleVersion).filter(
            RuleVersion.rule_name == rule_name,
            RuleVersion.version == version
        ).first()
        
        if existing:
            return build_response(
                False,
                error_code=ErrorCode.OPERATION_FAILED,
                message=f"Version {version} already exists for rule {rule_name}",
                rule_name=rule_name,
                version=version
            )
        
        rule = RuleVersion(
            rule_name=rule_name,
            version=version,
            content=content,
            status=RuleStatus.DRAFT
        )
        db.add(rule)
        db.commit()
        db.refresh(rule)
        
        audit = AuditRecord(
            rule_version_id=rule.id,
            action=AuditAction.CREATE,
            details=f"Created version {version} for rule {rule_name}"
        )
        db.add(audit)
        db.commit()
        
        logger.info(f"Created rule version: rule_name={rule_name}, version={version}")
        
        return build_response(
            True,
            version_id=rule.id,
            rule_name=rule.rule_name,
            version=rule.version,
            status=rule.status.value
        )
        
    except SQLAlchemyError as e:
        logger.error(f"Database error during create_rule_version: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            error_code=ErrorCode.DATABASE_ERROR,
            message="Database error occurred while creating rule version",
            details=str(e)
        )
    except Exception as e:
        logger.error(f"Unexpected error during create_rule_version: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            error_code=ErrorCode.OPERATION_FAILED,
            message="Unexpected error occurred while creating rule version",
            details=str(e)
        )


def publish_rule_version(db: Session, rule_version_id: int, gray_ratio: float = 1.0, operator: str = "system") -> dict:
    """
    发布规则版本
    支持灰度发布 (0.0 < gray_ratio < 1.0) 或全量发布 (gray_ratio >= 1.0)
    """
    try:
        if rule_version_id is None or rule_version_id <= 0:
            return build_response(
                False,
                error_code=ErrorCode.EMPTY_INPUT,
                message="rule_version_id must be a positive integer"
            )
        
        if gray_ratio < 0.0 or gray_ratio > 1.0:
            return build_response(
                False,
                error_code=ErrorCode.INVALID_GRAY_RATIO,
                message="gray_ratio must be between 0.0 and 1.0",
                provided=gray_ratio
            )
        
        rule = db.query(RuleVersion).filter(RuleVersion.id == rule_version_id).first()
        if not rule:
            logger.warning(f"Publish failed: version_id={rule_version_id} not found")
            return build_response(
                False,
                error_code=ErrorCode.VERSION_NOT_FOUND,
                message="Rule version not found",
                version_id=rule_version_id
            )
        
        operator = operator.strip() if operator else "system"
        
        existing_published = db.query(RuleVersion).filter(
            RuleVersion.rule_name == rule.rule_name,
            RuleVersion.status == RuleStatus.PUBLISHED
        ).first()
        
        publish_mode = None
        gray_strategy_created = None
        deprecated_version = None
        
        if gray_ratio == 0.0:
            return build_response(
                False,
                error_code=ErrorCode.INVALID_GRAY_RATIO,
                message="gray_ratio must be greater than 0.0 for gray release, or >= 1.0 for full release",
                provided=gray_ratio
            )
        elif existing_published and 0.0 < gray_ratio < 1.0:
            publish_mode = "gray"
            db.query(GrayStrategy).filter(
                GrayStrategy.is_active == 1,
                GrayStrategy.rule_version_id.in_(
                    db.query(RuleVersion.id).filter(
                        RuleVersion.rule_name == rule.rule_name
                    )
                )
            ).update({"is_active": 0}, synchronize_session=False)
            
            gray_strategy = GrayStrategy(
                rule_version_id=rule.id,
                gray_ratio=gray_ratio,
                is_active=1
            )
            db.add(gray_strategy)
            gray_strategy_created = gray_strategy
        elif gray_ratio >= 1.0:
            publish_mode = "full"
            db.query(GrayStrategy).filter(
                GrayStrategy.is_active == 1,
                GrayStrategy.rule_version_id.in_(
                    db.query(RuleVersion.id).filter(
                        RuleVersion.rule_name == rule.rule_name
                    )
                )
            ).update({"is_active": 0}, synchronize_session=False)
            
            if existing_published:
                existing_published.status = RuleStatus.DEPRECATED
                deprecated_version = existing_published
            rule.status = RuleStatus.PUBLISHED
        
        audit_details = f"Published version {rule.version} with gray_ratio={gray_ratio}, mode={publish_mode}"
        if deprecated_version:
            audit_details += f", deprecated version {deprecated_version.version}"
        
        audit = AuditRecord(
            rule_version_id=rule.id,
            action=AuditAction.PUBLISH,
            operator=operator,
            details=audit_details
        )
        db.add(audit)
        db.commit()
        db.refresh(rule)
        
        if existing_published:
            db.refresh(existing_published)
        
        logger.info(
            f"Published rule: rule_name={rule.rule_name}, version={rule.version}, "
            f"mode={publish_mode}, gray_ratio={gray_ratio}, operator={operator}"
        )
        
        result = {
            "version_id": rule.id,
            "rule_name": rule.rule_name,
            "version": rule.version,
            "status": rule.status.value,
            "publish_mode": publish_mode,
            "gray_ratio": gray_ratio
        }
        
        if gray_strategy_created:
            result["gray_strategy"] = {
                "id": gray_strategy_created.id,
                "is_active": gray_strategy_created.is_active
            }
        
        if deprecated_version:
            result["deprecated_version"] = {
                "id": deprecated_version.id,
                "version": deprecated_version.version,
                "status": deprecated_version.status.value
            }
        
        if existing_published and publish_mode == "gray":
            result["stable_version"] = {
                "id": existing_published.id,
                "version": existing_published.version,
                "status": existing_published.status.value
            }
        
        return build_response(True, **result)
        
    except SQLAlchemyError as e:
        logger.error(f"Database error during publish_rule_version: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            error_code=ErrorCode.DATABASE_ERROR,
            message="Database error occurred while publishing rule version",
            details=str(e)
        )
    except Exception as e:
        logger.error(f"Unexpected error during publish_rule_version: {str(e)}", exc_info=True)
        db.rollback()
        return build_response(
            False,
            error_code=ErrorCode.OPERATION_FAILED,
            message="Unexpected error occurred while publishing rule version",
            details=str(e)
        )
