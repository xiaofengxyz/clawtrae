from typing import Any, Dict, Optional
from fastapi import HTTPException, status


class BaseAPIException(HTTPException):
    status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR
    detail: str = "服务器内部错误"
    error_code: str = "INTERNAL_ERROR"
    
    def __init__(
        self,
        status_code: Optional[int] = None,
        detail: Optional[str] = None,
        error_code: Optional[str] = None,
        headers: Optional[Dict[str, Any]] = None,
    ):
        self.status_code = status_code or self.status_code
        self.detail = detail or self.detail
        self.error_code = error_code or self.error_code
        self.headers = headers
        super().__init__(
            status_code=self.status_code,
            detail=self.detail,
            headers=self.headers,
        )
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "error_code": self.error_code,
            "detail": self.detail,
            "status_code": self.status_code,
        }


class ServiceUnavailableException(BaseAPIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    detail = "服务暂时不可用"
    error_code = "SERVICE_UNAVAILABLE"


class OfflineEnvironmentException(ServiceUnavailableException):
    detail = "当前处于完全离线环境，无法获取实时数据"
    error_code = "OFFLINE_ENVIRONMENT"
    
    def __init__(self, data_type: str = "实时数据", *args, **kwargs):
        detail = f"当前处于完全离线环境，无法获取{data_type}。"
        detail += " 该功能需要外部网络连接或本地数据源支持。"
        super().__init__(detail=detail, *args, **kwargs)


class DataSourceUnavailableException(ServiceUnavailableException):
    detail = "数据源不可用"
    error_code = "DATA_SOURCE_UNAVAILABLE"
    
    def __init__(self, source_name: str, *args, **kwargs):
        self.detail = f"数据源 '{source_name}' 不可用，请检查配置。"
        super().__init__(detail=self.detail, *args, **kwargs)


class InvalidParameterException(BaseAPIException):
    status_code = status.HTTP_400_BAD_REQUEST
    detail = "参数无效"
    error_code = "INVALID_PARAMETER"
    
    def __init__(self, param_name: str, reason: str = None, *args, **kwargs):
        detail = f"参数 '{param_name}' 无效"
        if reason:
            detail += f": {reason}"
        super().__init__(detail=detail, error_code=self.error_code, *args, **kwargs)


class ResourceNotFoundException(BaseAPIException):
    status_code = status.HTTP_404_NOT_FOUND
    detail = "资源不存在"
    error_code = "RESOURCE_NOT_FOUND"
    
    def __init__(self, resource_type: str, resource_id: Any = None, *args, **kwargs):
        detail = f"{resource_type} 不存在"
        if resource_id:
            detail += f" (ID: {resource_id})"
        super().__init__(detail=detail, error_code=self.error_code, *args, **kwargs)
