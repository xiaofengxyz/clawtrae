import time
from typing import Any, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import RuleNotFoundException
from app.models import RuleVersion
from app.schemas import RuleEvaluateRequest, RuleEvaluateResponse
from app.services import GrayStrategyService, HitAuditService, RuleService, RuleVersionService


class RuleEvaluatorService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.rule_service = RuleService(db)
        self.version_service = RuleVersionService(db)
        self.gray_service = GrayStrategyService(db)
        self.audit_service = HitAuditService(db)

    async def evaluate(self, request: RuleEvaluateRequest) -> RuleEvaluateResponse:
        rule = await self.rule_service.get_by_id(request.rule_id)

        if not rule:
            raise RuleNotFoundException(
                message=f"规则不存在: {request.rule_id}",
                details={"rule_id": request.rule_id},
            )

        target_version: Optional[RuleVersion] = None
        is_gray_traffic = False

        gray_strategy = await self.gray_service.get_by_rule_id(request.rule_id)

        if gray_strategy:
            should_route_gray = await self.gray_service.should_route_to_gray(
                strategy=gray_strategy,
                user_id=request.user_id,
                user_tags=request.user_tags,
                region_code=request.region_code,
                request_data=request.request_data,
            )

            if should_route_gray:
                target_version = await self.version_service.get_by_id(gray_strategy.rule_version_id)
                is_gray_traffic = True

        if not target_version:
            target_version = await self.version_service.get_current_version(request.rule_id)
            if not target_version:
                raise RuleNotFoundException(
                    message=f"规则 {request.rule_id} 没有激活的版本",
                    details={"rule_id": request.rule_id},
                )

        start_time = time.perf_counter()

        try:
            is_hit, hit_score, hit_result = self._evaluate_rule_content(
                content=target_version.content,
                request_data=request.request_data,
            )
        except Exception as e:
            execution_time_ms = (time.perf_counter() - start_time) * 1000
            audit = await self.audit_service.create(
                rule_version_id=target_version.id,
                request_id=request.request_id,
                user_id=request.user_id,
                user_tags=request.user_tags,
                region_code=request.region_code,
                request_data=request.request_data,
                hit_result=None,
                is_hit=False,
                hit_score=None,
                execution_time_ms=execution_time_ms,
                error_message=str(e),
                is_gray_traffic=is_gray_traffic,
            )
            raise

        execution_time_ms = (time.perf_counter() - start_time) * 1000

        audit = await self.audit_service.create(
            rule_version_id=target_version.id,
            request_id=request.request_id,
            user_id=request.user_id,
            user_tags=request.user_tags,
            region_code=request.region_code,
            request_data=request.request_data,
            hit_result=hit_result,
            is_hit=is_hit,
            hit_score=hit_score,
            execution_time_ms=execution_time_ms,
            error_message=None,
            is_gray_traffic=is_gray_traffic,
        )

        return RuleEvaluateResponse(
            rule_id=request.rule_id,
            rule_version_id=target_version.id,
            version=target_version.version,
            is_hit=is_hit,
            hit_score=hit_score,
            hit_result=hit_result,
            execution_time_ms=execution_time_ms,
            is_gray_traffic=is_gray_traffic,
            audit_id=audit.id,
        )

    def _evaluate_rule_content(
        self,
        content: dict[str, Any],
        request_data: dict[str, Any],
    ) -> tuple[bool, Optional[float], Optional[dict[str, Any]]]:
        rule_type = content.get("type", "default")

        if rule_type == "score_based":
            return self._evaluate_score_based(content, request_data)
        elif rule_type == "condition_based":
            return self._evaluate_condition_based(content, request_data)
        elif rule_type == "list_based":
            return self._evaluate_list_based(content, request_data)
        else:
            return self._evaluate_default(content, request_data)

    def _evaluate_score_based(
        self,
        content: dict[str, Any],
        request_data: dict[str, Any],
    ) -> tuple[bool, Optional[float], Optional[dict[str, Any]]]:
        factors = content.get("factors", [])
        threshold = content.get("threshold", 0)
        total_score = 0.0
        matched_factors = []

        for factor in factors:
            factor_name = factor.get("name")
            factor_weight = factor.get("weight", 0)
            conditions = factor.get("conditions", {})

            if self._check_conditions(conditions, request_data):
                total_score += factor_weight
                matched_factors.append(
                    {
                        "name": factor_name,
                        "weight": factor_weight,
                    }
                )

        is_hit = total_score >= threshold
        hit_result = {
            "type": "score_based",
            "total_score": total_score,
            "threshold": threshold,
            "matched_factors": matched_factors,
        }

        return is_hit, total_score, hit_result

    def _evaluate_condition_based(
        self,
        content: dict[str, Any],
        request_data: dict[str, Any],
    ) -> tuple[bool, Optional[float], Optional[dict[str, Any]]]:
        conditions = content.get("conditions", {})
        logic = content.get("logic", "all")

        matched_conditions = {}
        is_hit = False

        if logic == "all":
            is_hit = self._check_all_conditions(conditions, request_data, matched_conditions)
        elif logic == "any":
            is_hit = self._check_any_conditions(conditions, request_data, matched_conditions)

        hit_result = {
            "type": "condition_based",
            "logic": logic,
            "matched_conditions": matched_conditions,
        }

        return is_hit, 100.0 if is_hit else 0.0, hit_result

    def _evaluate_list_based(
        self,
        content: dict[str, Any],
        request_data: dict[str, Any],
    ) -> tuple[bool, Optional[float], Optional[dict[str, Any]]]:
        field = content.get("field")
        whitelist = content.get("whitelist", [])
        blacklist = content.get("blacklist", [])
        list_type = content.get("list_type", "blacklist")

        if not field:
            return False, 0.0, {"type": "list_based", "error": "No field specified"}

        value = self._get_nested_value(request_data, field)

        in_whitelist = value in whitelist
        in_blacklist = value in blacklist

        is_hit = False
        if list_type == "blacklist":
            is_hit = in_blacklist and not in_whitelist
        elif list_type == "whitelist":
            is_hit = not in_whitelist

        hit_result = {
            "type": "list_based",
            "field": field,
            "value": value,
            "list_type": list_type,
            "in_whitelist": in_whitelist,
            "in_blacklist": in_blacklist,
        }

        return is_hit, 100.0 if is_hit else 0.0, hit_result

    def _evaluate_default(
        self,
        content: dict[str, Any],
        request_data: dict[str, Any],
    ) -> tuple[bool, Optional[float], Optional[dict[str, Any]]]:
        default_result = content.get("default_result", False)
        hit_result = {
            "type": "default",
            "default_result": default_result,
        }
        return default_result, 100.0 if default_result else 0.0, hit_result

    def _check_conditions(self, conditions: dict[str, Any], data: dict[str, Any]) -> bool:
        for key, expected_value in conditions.items():
            actual_value = self._get_nested_value(data, key)

            if isinstance(expected_value, dict):
                if "$in" in expected_value:
                    if actual_value not in expected_value["$in"]:
                        return False
                elif "$gt" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value > expected_value["$gt"]):
                        return False
                elif "$gte" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value >= expected_value["$gte"]):
                        return False
                elif "$lt" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value < expected_value["$lt"]):
                        return False
                elif "$lte" in expected_value:
                    if not (isinstance(actual_value, (int, float)) and actual_value <= expected_value["$lte"]):
                        return False
                elif "$contains" in expected_value:
                    if not (isinstance(actual_value, str) and expected_value["$contains"] in actual_value):
                        return False
                elif "$regex" in expected_value:
                    import re

                    if not (isinstance(actual_value, str) and re.search(expected_value["$regex"], actual_value)):
                        return False
            else:
                if actual_value != expected_value:
                    return False

        return True

    def _check_all_conditions(
        self,
        conditions: dict[str, Any],
        data: dict[str, Any],
        matched: dict[str, Any],
    ) -> bool:
        for key, expected_value in conditions.items():
            actual_value = self._get_nested_value(data, key)

            if isinstance(expected_value, dict):
                condition_met = self._check_operator_condition(expected_value, actual_value)
            else:
                condition_met = actual_value == expected_value

            if not condition_met:
                return False

            matched[key] = {
                "expected": expected_value,
                "actual": actual_value,
            }

        return True

    def _check_any_conditions(
        self,
        conditions: dict[str, Any],
        data: dict[str, Any],
        matched: dict[str, Any],
    ) -> bool:
        for key, expected_value in conditions.items():
            actual_value = self._get_nested_value(data, key)

            if isinstance(expected_value, dict):
                condition_met = self._check_operator_condition(expected_value, actual_value)
            else:
                condition_met = actual_value == expected_value

            if condition_met:
                matched[key] = {
                    "expected": expected_value,
                    "actual": actual_value,
                }
                return True

        return False

    def _check_operator_condition(self, operator_dict: dict[str, Any], actual_value: Any) -> bool:
        if "$in" in operator_dict:
            return actual_value in operator_dict["$in"]
        elif "$gt" in operator_dict:
            return isinstance(actual_value, (int, float)) and actual_value > operator_dict["$gt"]
        elif "$gte" in operator_dict:
            return isinstance(actual_value, (int, float)) and actual_value >= operator_dict["$gte"]
        elif "$lt" in operator_dict:
            return isinstance(actual_value, (int, float)) and actual_value < operator_dict["$lt"]
        elif "$lte" in operator_dict:
            return isinstance(actual_value, (int, float)) and actual_value <= operator_dict["$lte"]
        elif "$contains" in operator_dict:
            return isinstance(actual_value, str) and operator_dict["$contains"] in actual_value
        elif "$regex" in operator_dict:
            import re

            return isinstance(actual_value, str) and re.search(operator_dict["$regex"], actual_value)
        return False

    def _get_nested_value(self, data: dict[str, Any], key: str) -> Any:
        keys = key.split(".")
        value: Any = data

        for k in keys:
            if isinstance(value, dict) and k in value:
                value = value[k]
            else:
                return None

        return value
