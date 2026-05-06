from datetime import datetime
from typing import Generic, List, Optional, TypeVar, Any
from pydantic import BaseModel, Field


DataT = TypeVar("DataT")


class BaseResponse(BaseModel, Generic[DataT]):
    code: int = Field(default=200, description="状态码")
    message: str = Field(default="success", description="响应消息")
    data: Optional[DataT] = Field(default=None, description="响应数据")
    timestamp: datetime = Field(default_factory=datetime.utcnow, description="时间戳")
    
    class Config:
        from_attributes = True


class ErrorResponse(BaseModel):
    code: int = Field(description="错误状态码")
    message: str = Field(description="错误消息")
    error_code: str = Field(description="错误标识")
    details: Optional[dict] = Field(default=None, description="详细信息")
    timestamp: datetime = Field(default_factory=datetime.utcnow, description="时间戳")
    
    class Config:
        from_attributes = True


class ServiceAvailability(BaseModel):
    service_name: str = Field(description="服务名称")
    is_available: bool = Field(default=False, description="是否可用")
    availability_reason: str = Field(description="可用/不可用原因")
    required_dependencies: List[str] = Field(default_factory=list, description="所需依赖")
    configuration_status: dict = Field(default_factory=dict, description="配置状态")


class PaginatedResponse(BaseModel, Generic[DataT]):
    items: List[DataT] = Field(default_factory=list, description="数据列表")
    total: int = Field(default=0, description="总数")
    page: int = Field(default=1, description="当前页")
    page_size: int = Field(default=10, description="每页数量")
    has_next: bool = Field(default=False, description="是否有下一页")
    has_prev: bool = Field(default=False, description="是否有上一页")
