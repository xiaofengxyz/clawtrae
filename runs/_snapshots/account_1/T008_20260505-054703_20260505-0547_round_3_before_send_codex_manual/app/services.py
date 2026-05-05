import hashlib
import random
from typing import Optional, Tuple

from sqlalchemy.orm import Session

from app.models import (
    AuditAction,
    AuditRecord,
    GrayStrategy,
    HitRecord,
    RuleStatus,
    RuleVersion,
)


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
    stable_version, gray_version = get_active_rule_versions(db, rule_name)
    
    use_gray = False
    selected_version = stable_version
    
    if gray_version:
        gray_strategy = db.query(GrayStrategy).filter(
            GrayStrategy.rule_version_id == gray_version.id,
            GrayStrategy.is_active == 1
        ).first()
        
        if gray_strategy:
            use_gray = should_hit_new_version(request_id, gray_strategy.gray_ratio)
            if use_gray:
                selected_version = gray_version
    
    if not selected_version:
        return {
            "hit": False,
            "message": "No active rule version found"
        }
    
    hit_result = "pass" if random.random() > 0.5 else "block"
    
    hit_record = HitRecord(
        request_id=request_id,
        rule_version_id=selected_version.id,
        is_new_version=1 if use_gray else 0,
        hit_result=hit_result
    )
    db.add(hit_record)
    db.commit()
    
    return {
        "hit": True,
        "version_id": selected_version.id,
        "version": selected_version.version,
        "is_gray": use_gray,
        "result": hit_result
    }


def rollback_rule(db: Session, rule_name: str, operator: str = "system") -> dict:
    """
    回滚规则到上一个版本
    审计记录关联回滚后生效的版本
    """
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
            
            return {
                "success": True,
                "current_version_id": current_published.id,
                "current_version": current_published.version,
                "rolled_back_from": f"gray version {gray_version.version if gray_version else 'unknown'}",
                "action": "disabled_gray_strategy"
            }
        else:
            db.commit()
            return {
                "success": False,
                "message": "No published stable version to rollback to"
            }
    
    if not current_published:
        return {
            "success": False,
            "message": "No published version to rollback from"
        }
    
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
        return {
            "success": False,
            "message": "No previous version to rollback to"
        }
    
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
    
    return {
        "success": True,
        "current_version_id": previous_version.id,
        "current_version": previous_version.version,
        "rolled_back_from": current_published.version,
        "action": "rolled_back_stable_version"
    }


def create_rule_version(db: Session, rule_name: str, version: str, content: str) -> RuleVersion:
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
        details=f"Created version {version}"
    )
    db.add(audit)
    db.commit()
    
    return rule


def publish_rule_version(db: Session, rule_version_id: int, gray_ratio: float = 1.0) -> dict:
    rule = db.query(RuleVersion).filter(RuleVersion.id == rule_version_id).first()
    if not rule:
        return {"success": False, "message": "Rule version not found"}
    
    if gray_ratio < 0.0 or gray_ratio > 1.0:
        return {"success": False, "message": "gray_ratio must be between 0.0 and 1.0"}
    
    existing_published = db.query(RuleVersion).filter(
        RuleVersion.rule_name == rule.rule_name,
        RuleVersion.status == RuleStatus.PUBLISHED
    ).first()
    
    if existing_published and 0.0 < gray_ratio < 1.0:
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
    elif gray_ratio >= 1.0:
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
        rule.status = RuleStatus.PUBLISHED
    else:
        return {"success": False, "message": "gray_ratio must be greater than 0.0 for gray release, or >= 1.0 for full release"}
    
    audit = AuditRecord(
        rule_version_id=rule.id,
        action=AuditAction.PUBLISH,
        details=f"Published version {rule.version} with gray_ratio={gray_ratio}"
    )
    db.add(audit)
    db.commit()
    
    return {
        "success": True,
        "version_id": rule.id,
        "version": rule.version,
        "status": rule.status.value
    }
