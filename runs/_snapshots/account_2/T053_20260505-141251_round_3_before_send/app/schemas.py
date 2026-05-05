from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator

RuleStatus = Literal["draft", "active", "inactive", "archived"]
RuleVersionStatus = Literal["draft", "published", "rolled_back", "archived"]
GrayStrategyStatus = Literal["active", "paused", "ended"]
GrayStrategyType = Literal["percentage", "user_list", "user_tag", "region", "custom"]


class PaginationParams(BaseModel):
    page: int = Field(1, ge=1, description="页码，从1开始")
    page_size: int = Field(20, ge=1, le=100, description="每页数量")


class PaginatedResponse(BaseModel):
    items: list[Any]
    total: int
    page: int
    page_size: int
    total_pages: int


class RuleCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="规则名称")
    description: Optional[str] = Field(None, max_length=2000, description="规则描述")
    category: Optional[str] = Field(None, max_length=100, description="规则分类")
    created_by: Optional[str] = Field(None, max_length=255, description="创建人")


class RuleUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255, description="规则名称")
    description: Optional[str] = Field(None, max_length=2000, description="规则描述")
    category: Optional[str] = Field(None, max_length=100, description="规则分类")
    status: Optional[RuleStatus] = Field(None, description="规则状态")
    updated_by: Optional[str] = Field(None, max_length=255, description="更新人")


class RuleResponse(BaseModel):
    id: str
    name: str
    description: Optional[str]
    category: Optional[str]
    status: RuleStatus
    created_by: Optional[str]
    updated_by: Optional[str]
    created_at: datetime
    updated_at: datetime
    current_version: Optional["RuleVersionResponse"] = None

    class Config:
        from_attributes = True


class RuleVersionCreate(BaseModel):
    rule_id: str = Field(..., description="规则ID")
    content: dict[str, Any] = Field(..., description="规则内容")
    change_log: Optional[str] = Field(None, max_length=2000, description="变更日志")
    created_by: Optional[str] = Field(None, max_length=255, description="创建人")


class RuleVersionUpdate(BaseModel):
    content: Optional[dict[str, Any]] = Field(None, description="规则内容")
    change_log: Optional[str] = Field(None, max_length=2000, description="变更日志")


class RuleVersionPublish(BaseModel):
    published_by: Optional[str] = Field(None, max_length=255, description="发布人")


class RuleVersionResponse(BaseModel):
    id: str
    rule_id: str
    version: int
    content: dict[str, Any]
    content_hash: str
    change_log: Optional[str]
    status: RuleVersionStatus
    is_current: bool
    published_at: Optional[datetime]
    rolled_back_at: Optional[datetime]
    created_by: Optional[str]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class GrayStrategyCreate(BaseModel):
    rule_id: str = Field(..., description="规则ID")
    rule_version_id: str = Field(..., description="规则版本ID")
    strategy_type: GrayStrategyType = Field(..., description="灰度策略类型")
    traffic_percentage: Optional[float] = Field(None, ge=0, le=100, description="流量百分比")
    user_ids: Optional[list[str]] = Field(None, description="指定用户ID列表")
    user_tags: Optional[list[str]] = Field(None, description="指定用户标签列表")
    region_codes: Optional[list[str]] = Field(None, description="指定地区代码列表")
    custom_conditions: Optional[dict[str, Any]] = Field(None, description="自定义条件")
    created_by: Optional[str] = Field(None, max_length=255, description="创建人")

    @field_validator("traffic_percentage")
    @classmethod
    def validate_traffic_percentage(cls, v: Optional[float], info: Any) -> Optional[float]:
        strategy_type = info.data.get("strategy_type")
        if strategy_type == "percentage" and v is None:
            raise ValueError("百分比策略必须指定traffic_percentage")
        return v


class GrayStrategyUpdate(BaseModel):
    strategy_type: Optional[GrayStrategyType] = Field(None, description="灰度策略类型")
    traffic_percentage: Optional[float] = Field(None, ge=0, le=100, description="流量百分比")
    user_ids: Optional[list[str]] = Field(None, description="指定用户ID列表")
    user_tags: Optional[list[str]] = Field(None, description="指定用户标签列表")
    region_codes: Optional[list[str]] = Field(None, description="指定地区代码列表")
    custom_conditions: Optional[dict[str, Any]] = Field(None, description="自定义条件")
    status: Optional[GrayStrategyStatus] = Field(None, description="策略状态")


class GrayStrategyResponse(BaseModel):
    id: str
    rule_id: str
    rule_version_id: str
    strategy_type: GrayStrategyType
    traffic_percentage: Optional[float]
    user_ids: Optional[list[str]]
    user_tags: Optional[list[str]]
    region_codes: Optional[list[str]]
    custom_conditions: Optional[dict[str, Any]]
    status: GrayStrategyStatus
    started_at: datetime
    ended_at: Optional[datetime]
    created_by: Optional[str]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class RollbackRequest(BaseModel):
    rule_id: str = Field(..., description="规则ID")
    target_version_id: str = Field(..., description="目标版本ID")
    reason: Optional[str] = Field(None, max_length=2000, description="回滚原因")
    rolled_back_by: Optional[str] = Field(None, max_length=255, description="回滚操作人")


class RollbackResponse(BaseModel):
    rule_id: str
    from_version_id: str
    to_version_id: str
    from_version: int
    to_version: int
    rolled_back_at: datetime
    reason: Optional[str]
    rolled_back_by: Optional[str]


class HitAuditQuery(BaseModel):
    rule_id: Optional[str] = Field(None, description="规则ID")
    rule_version_id: Optional[str] = Field(None, description="规则版本ID")
    request_id: Optional[str] = Field(None, description="请求ID")
    user_id: Optional[str] = Field(None, description="用户ID")
    is_hit: Optional[bool] = Field(None, description="是否命中")
    is_gray_traffic: Optional[bool] = Field(None, description="是否灰度流量")
    start_time: Optional[datetime] = Field(None, description="开始时间")
    end_time: Optional[datetime] = Field(None, description="结束时间")


class HitAuditResponse(BaseModel):
    id: str
    rule_version_id: str
    rule_id: Optional[str]
    rule_name: Optional[str]
    version: Optional[int]
    request_id: Optional[str]
    user_id: Optional[str]
    user_tags: Optional[list[str]]
    region_code: Optional[str]
    request_data: Optional[dict[str, Any]]
    hit_result: Optional[dict[str, Any]]
    is_hit: bool
    hit_score: Optional[float]
    execution_time_ms: Optional[float]
    error_message: Optional[str]
    is_gray_traffic: bool
    created_at: datetime

    class Config:
        from_attributes = True


class RuleEvaluateRequest(BaseModel):
    rule_id: str = Field(..., description="规则ID")
    request_data: dict[str, Any] = Field(..., description="请求数据")
    request_id: Optional[str] = Field(None, description="请求ID")
    user_id: Optional[str] = Field(None, description="用户ID")
    user_tags: Optional[list[str]] = Field(None, description="用户标签")
    region_code: Optional[str] = Field(None, description="地区代码")


class RuleEvaluateResponse(BaseModel):
    rule_id: str
    rule_version_id: str
    version: int
    is_hit: bool
    hit_score: Optional[float]
    hit_result: Optional[dict[str, Any]]
    execution_time_ms: float
    is_gray_traffic: bool
    audit_id: str


RuleResponse.model_rebuild()
