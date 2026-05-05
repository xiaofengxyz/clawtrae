from typing import Any, Optional

from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel


class ErrorResponse(BaseModel):
    error_code: str
    message: str
    details: Optional[dict[str, Any]] = None


class RiskRuleException(Exception):
    error_code: str = "INTERNAL_ERROR"
    status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR
    message: str = "内部服务器错误"

    def __init__(
        self,
        message: Optional[str] = None,
        details: Optional[dict[str, Any]] = None,
    ) -> None:
        self.message = message or self.message
        self.details = details
        super().__init__(self.message)


class NotFoundException(RiskRuleException):
    error_code: str = "NOT_FOUND"
    status_code: int = status.HTTP_404_NOT_FOUND
    message: str = "资源不存在"


class RuleNotFoundException(NotFoundException):
    error_code: str = "RULE_NOT_FOUND"
    message: str = "规则不存在"


class RuleVersionNotFoundException(NotFoundException):
    error_code: str = "RULE_VERSION_NOT_FOUND"
    message: str = "规则版本不存在"


class GrayStrategyNotFoundException(NotFoundException):
    error_code: str = "GRAY_STRATEGY_NOT_FOUND"
    message: str = "灰度策略不存在"


class HitAuditNotFoundException(NotFoundException):
    error_code: str = "HIT_AUDIT_NOT_FOUND"
    message: str = "命中记录不存在"


class BadRequestException(RiskRuleException):
    error_code: str = "BAD_REQUEST"
    status_code: int = status.HTTP_400_BAD_REQUEST
    message: str = "请求参数错误"


class InvalidRuleContentException(BadRequestException):
    error_code: str = "INVALID_RULE_CONTENT"
    message: str = "规则内容无效"


class VersionConflictException(BadRequestException):
    error_code: str = "VERSION_CONFLICT"
    message: str = "版本冲突"


class GrayStrategyConflictException(BadRequestException):
    error_code: str = "GRAY_STRATEGY_CONFLICT"
    message: str = "灰度策略冲突"


class InvalidGrayStrategyException(BadRequestException):
    error_code: str = "INVALID_GRAY_STRATEGY"
    message: str = "灰度策略无效"


class RollbackFailedException(BadRequestException):
    error_code: str = "ROLLBACK_FAILED"
    message: str = "回滚失败"


class UnauthorizedException(RiskRuleException):
    error_code: str = "UNAUTHORIZED"
    status_code: int = status.HTTP_401_UNAUTHORIZED
    message: str = "未授权访问"


class ForbiddenException(RiskRuleException):
    error_code: str = "FORBIDDEN"
    status_code: int = status.HTTP_403_FORBIDDEN
    message: str = "权限不足"


class ConflictException(RiskRuleException):
    error_code: str = "CONFLICT"
    status_code: int = status.HTTP_409_CONFLICT
    message: str = "资源冲突"


class InvalidStateException(RiskRuleException):
    error_code: str = "INVALID_STATE"
    status_code: int = status.HTTP_409_CONFLICT
    message: str = "无效的状态转换"


class EmptyResultException(RiskRuleException):
    error_code: str = "EMPTY_RESULT"
    status_code: int = status.HTTP_200_OK
    message: str = "查询结果为空"


class PermissionDeniedException(RiskRuleException):
    error_code: str = "PERMISSION_DENIED"
    status_code: int = status.HTTP_403_FORBIDDEN
    message: str = "权限不足，无法执行此操作"


class ValidationException(RiskRuleException):
    error_code: str = "VALIDATION_ERROR"
    status_code: int = status.HTTP_422_UNPROCESSABLE_ENTITY
    message: str = "数据验证失败"


class OperationFailedException(RiskRuleException):
    error_code: str = "OPERATION_FAILED"
    status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR
    message: str = "操作执行失败"


async def risk_rule_exception_handler(request: Request, exc: RiskRuleException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=ErrorResponse(
            error_code=exc.error_code,
            message=exc.message,
            details=exc.details,
        ).model_dump(),
    )


async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    error_code = {
        status.HTTP_400_BAD_REQUEST: "BAD_REQUEST",
        status.HTTP_401_UNAUTHORIZED: "UNAUTHORIZED",
        status.HTTP_403_FORBIDDEN: "FORBIDDEN",
        status.HTTP_404_NOT_FOUND: "NOT_FOUND",
        status.HTTP_409_CONFLICT: "CONFLICT",
        status.HTTP_422_UNPROCESSABLE_ENTITY: "VALIDATION_ERROR",
        status.HTTP_500_INTERNAL_SERVER_ERROR: "INTERNAL_ERROR",
    }.get(exc.status_code, "HTTP_ERROR")

    return JSONResponse(
        status_code=exc.status_code,
        content=ErrorResponse(
            error_code=error_code,
            message=exc.detail or "请求处理失败",
            details=None,
        ).model_dump(),
    )


async def general_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=ErrorResponse(
            error_code="INTERNAL_ERROR",
            message="内部服务器错误",
            details=None,
        ).model_dump(),
    )
