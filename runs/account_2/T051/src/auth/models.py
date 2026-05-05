from typing import Dict, Any, Optional
from dataclasses import dataclass, field
from datetime import datetime


@dataclass
class AuthRequest:
    app_key: str
    redirect_uri: str
    response_type: str = "code"
    scope: str = ""
    state: Optional[str] = None
    nonce: Optional[str] = None
    display: Optional[str] = None
    prompt: Optional[str] = None
    login_hint: Optional[str] = None
    extra_params: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        params = {
            "app_key": self.app_key,
            "redirect_uri": self.redirect_uri,
            "response_type": self.response_type,
        }
        if self.scope:
            params["scope"] = self.scope
        if self.state:
            params["state"] = self.state
        if self.nonce:
            params["nonce"] = self.nonce
        if self.display:
            params["display"] = self.display
        if self.prompt:
            params["prompt"] = self.prompt
        if self.login_hint:
            params["login_hint"] = self.login_hint
        params.update(self.extra_params)
        return params


@dataclass
class AuthResponse:
    code: Optional[str] = None
    state: Optional[str] = None
    error: Optional[str] = None
    error_description: Optional[str] = None
    success: bool = True
    
    def to_dict(self) -> Dict[str, Any]:
        if self.success:
            return {
                "success": True,
                "code": self.code,
                "state": self.state,
            }
        return {
            "success": False,
            "error": self.error,
            "error_description": self.error_description,
        }


@dataclass
class CallbackRequest:
    code: Optional[str] = None
    state: Optional[str] = None
    error: Optional[str] = None
    error_description: Optional[str] = None
    signature: Optional[str] = None
    timestamp: Optional[str] = None
    nonce: Optional[str] = None
    app_key: Optional[str] = None
    extra_params: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        params = {}
        if self.code:
            params["code"] = self.code
        if self.state:
            params["state"] = self.state
        if self.error:
            params["error"] = self.error
        if self.error_description:
            params["error_description"] = self.error_description
        if self.signature:
            params["signature"] = self.signature
        if self.timestamp:
            params["timestamp"] = self.timestamp
        if self.nonce:
            params["nonce"] = self.nonce
        if self.app_key:
            params["app_key"] = self.app_key
        params.update(self.extra_params)
        return params
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "CallbackRequest":
        return cls(
            code=data.get("code"),
            state=data.get("state"),
            error=data.get("error"),
            error_description=data.get("error_description"),
            signature=data.get("signature"),
            timestamp=data.get("timestamp"),
            nonce=data.get("nonce"),
            app_key=data.get("app_key"),
            extra_params={k: v for k, v in data.items() if k not in [
                "code", "state", "error", "error_description", 
                "signature", "timestamp", "nonce", "app_key"
            ]},
        )


@dataclass
class TokenInfo:
    access_token: str
    token_type: str = "Bearer"
    expires_in: int = 7200
    refresh_token: Optional[str] = None
    scope: Optional[str] = None
    id_token: Optional[str] = None
    created_at: datetime = field(default_factory=datetime.now)
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "access_token": self.access_token,
            "token_type": self.token_type,
            "expires_in": self.expires_in,
            "refresh_token": self.refresh_token,
            "scope": self.scope,
            "id_token": self.id_token,
            "created_at": self.created_at.isoformat(),
        }
    
    @property
    def is_expired(self) -> bool:
        from datetime import timedelta
        return datetime.now() > self.created_at + timedelta(seconds=self.expires_in)


@dataclass
class UserInfo:
    user_id: str
    user_name: Optional[str] = None
    id_card_hash: Optional[str] = None
    phone_hash: Optional[str] = None
    email_hash: Optional[str] = None
    org_name: Optional[str] = None
    org_code: Optional[str] = None
    auth_level: Optional[str] = None
    extra_attrs: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "user_id": self.user_id,
            "user_name": self.user_name,
            "id_card_hash": self.id_card_hash,
            "phone_hash": self.phone_hash,
            "email_hash": self.email_hash,
            "org_name": self.org_name,
            "org_code": self.org_code,
            "auth_level": self.auth_level,
            **self.extra_attrs,
        }
