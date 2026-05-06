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


class APICallFailedException(ServiceUnavailableException):
    detail = "API调用失败"
    error_code = "API_CALL_FAILED"
    
    def __init__(self, api_name: str, status_code: int = None, response: str = None, *args, **kwargs):
        detail = f"调用 {api_name} API失败"
        if status_code:
            detail += f" (HTTP状态码: {status_code})"
        if response:
            detail += f" - 响应: {response[:200]}" if len(response) > 200 else f" - 响应: {response}"
        super().__init__(detail=detail, error_code=self.error_code, *args, **kwargs)


class NetworkTimeoutException(APICallFailedException):
    detail = "网络请求超时"
    error_code = "NETWORK_TIMEOUT"
    
    def __init__(self, api_name: str, timeout_seconds: float = None, *args, **kwargs):
        detail = f"调用 {api_name} API时网络超时"
        if timeout_seconds:
            detail += f" (超时时间: {timeout_seconds}秒)"
        detail += "。请检查网络连接或增加超时配置。"
        super().__init__(api_name=api_name, detail=detail, error_code=self.error_code, *args, **kwargs)


class NetworkConnectionException(APICallFailedException):
    detail = "网络连接失败"
    error_code = "NETWORK_CONNECTION_FAILED"
    
    def __init__(self, api_name: str, reason: str = None, *args, **kwargs):
        detail = f"无法连接到 {api_name} API"
        if reason:
            detail += f": {reason}"
        detail += "。请检查网络连接和API地址配置。"
        super().__init__(api_name=api_name, detail=detail, error_code=self.error_code, *args, **kwargs)


class APIAuthenticationException(BaseAPIException):
    status_code = status.HTTP_401_UNAUTHORIZED
    detail = "API认证失败"
    error_code = "API_AUTHENTICATION_FAILED"
    
    def __init__(self, api_name: str, *args, **kwargs):
        detail = f"{api_name} API认证失败。请检查API密钥是否有效。"
        super().__init__(detail=detail, error_code=self.error_code, *args, **kwargs)


class APIInvalidResponseException(BaseAPIException):
    status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
    detail = "API响应格式无效"
    error_code = "API_INVALID_RESPONSE"
    
    def __init__(self, api_name: str, response_preview: str = None, *args, **kwargs):
        detail = f"{api_name} API返回的响应格式无效"
        if response_preview:
            detail += f"。响应预览: {response_preview[:200]}"
        super().__init__(detail=detail, error_code=self.error_code, *args, **kwargs)


class APIRateLimitException(BaseAPIException):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    detail = "API调用频率超限"
    error_code = "API_RATE_LIMIT_EXCEEDED"
    
    def __init__(self, api_name: str, retry_after: int = None, *args, **kwargs):
        detail = f"{api_name} API调用频率超限"
        if retry_after:
            detail += f"。请在 {retry_after} 秒后重试。"
        super().__init__(detail=detail, error_code=self.error_code, *args, **kwargs)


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
