import hashlib
import time
import secrets
import string
import urllib.parse
from typing import Dict, Any, Optional, Tuple
from datetime import datetime, timedelta
from abc import ABC, abstractmethod

from .base import BaseAuthClient, AuthMode, SignatureAlgorithm
from .config import AuthConfig
from .exceptions import (
    AuthError,
    CallbackError,
    StateMismatchError,
    StateExpiredError,
    SignatureError,
    TokenError,
    UserInfoError,
    AuthorizationCodeError,
)
from .signature import SignatureVerifier
from .models import (
    AuthRequest,
    AuthResponse,
    CallbackRequest,
    TokenInfo,
    UserInfo,
)


class StateStore(ABC):
    @abstractmethod
    def store(self, state: str, value: Dict[str, Any], ttl_seconds: int = 300) -> None:
        pass
    
    @abstractmethod
    def retrieve(self, state: str) -> Optional[Dict[str, Any]]:
        pass
    
    @abstractmethod
    def remove(self, state: str) -> bool:
        pass


class InMemoryStateStore(StateStore):
    def __init__(self):
        self._states: Dict[str, Tuple[Dict[str, Any], datetime]] = {}
    
    def store(self, state: str, value: Dict[str, Any], ttl_seconds: int = 300) -> None:
        expires_at = datetime.now() + timedelta(seconds=ttl_seconds)
        self._states[state] = (value, expires_at)
        self._cleanup_expired()
    
    def retrieve(self, state: str) -> Optional[Dict[str, Any]]:
        self._cleanup_expired()
        
        if state not in self._states:
            return None
        
        value, expires_at = self._states[state]
        return value
    
    def remove(self, state: str) -> bool:
        if state in self._states:
            del self._states[state]
            return True
        return False
    
    def _cleanup_expired(self) -> None:
        now = datetime.now()
        expired_states = [
            state for state, (_, expires_at) in self._states.items()
            if expires_at < now
        ]
        for state in expired_states:
            del self._states[state]


class AuthClient(BaseAuthClient):
    def __init__(
        self,
        config: AuthConfig,
        state_store: Optional[StateStore] = None,
        signature_verifier: Optional[SignatureVerifier] = None,
    ):
        self.config = config
        self.config.validate()
        
        self.state_store = state_store or InMemoryStateStore()
        self.signature_verifier = signature_verifier or SignatureVerifier(
            config.signature_algorithm
        )
    
    def generate_state(self) -> str:
        return secrets.token_urlsafe(32)
    
    def generate_nonce(self, length: Optional[int] = None) -> str:
        length = length or self.config.nonce_length
        chars = string.ascii_letters + string.digits
        return "".join(secrets.choice(chars) for _ in range(length))
    
    def get_timestamp(self) -> str:
        return str(int(time.time()))
    
    def build_auth_url(self, request: AuthRequest) -> str:
        params = request.to_dict()
        
        state = params.get("state") or self.generate_state()
        params["state"] = state
        
        nonce = params.get("nonce") or self.generate_nonce()
        params["nonce"] = nonce
        
        self.state_store.store(
            state,
            {
                "nonce": nonce,
                "redirect_uri": request.redirect_uri,
                "created_at": datetime.now().isoformat(),
            },
            ttl_seconds=self.config.state_expiry_seconds,
        )
        
        if self.config.auth_mode == AuthMode.OAUTH2:
            return self._build_oauth2_url(params)
        elif self.config.auth_mode == AuthMode.SAML:
            return self._build_saml_url(params)
        else:
            return self._build_custom_url(params)
    
    def _build_oauth2_url(self, params: Dict[str, Any]) -> str:
        base_url = self.config.auth_endpoint
        query_string = urllib.parse.urlencode(params, doseq=True)
        
        if "?" in base_url:
            separator = "&"
        else:
            separator = "?"
        
        return f"{base_url}{separator}{query_string}"
    
    def _build_saml_url(self, params: Dict[str, Any]) -> str:
        base_url = self.config.auth_endpoint
        
        saml_params = {
            "SAMLRequest": params.get("saml_request", ""),
            "RelayState": params.get("state", ""),
        }
        if params.get("signature"):
            saml_params["Signature"] = params["signature"]
            saml_params["SigAlg"] = params.get("sig_alg", "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256")
        
        query_string = urllib.parse.urlencode(saml_params, doseq=True)
        
        if "?" in base_url:
            separator = "&"
        else:
            separator = "?"
        
        return f"{base_url}{separator}{query_string}"
    
    def _build_custom_url(self, params: Dict[str, Any]) -> str:
        base_url = self.config.auth_endpoint
        query_string = urllib.parse.urlencode(params, doseq=True)
        
        if "?" in base_url:
            separator = "&"
        else:
            separator = "?"
        
        return f"{base_url}{separator}{query_string}"
    
    def handle_callback(self, callback_params: Dict[str, Any]) -> AuthResponse:
        callback = CallbackRequest.from_dict(callback_params)
        
        if callback.error:
            raise CallbackError(
                message=callback.error_description or f"认证失败: {callback.error}",
                error_code=callback.error,
            )
        
        if not callback.code:
            raise CallbackError(
                message="回调参数中缺少授权码(code)",
                error_code="MISSING_CODE",
            )
        
        if callback.state:
            self._validate_state(callback.state)
        
        if callback.signature:
            self._verify_callback_signature(callback)
        
        return AuthResponse(
            code=callback.code,
            state=callback.state,
            success=True,
        )
    
    def _validate_state(self, state: str) -> None:
        stored_data = self.state_store.retrieve(state)
        
        if stored_data is None:
            raise StateMismatchError("State参数无效或已过期")
        
        created_at_str = stored_data.get("created_at")
        if created_at_str:
            try:
                created_at = datetime.fromisoformat(created_at_str)
                expires_at = created_at + timedelta(
                    seconds=self.config.state_expiry_seconds
                )
                if datetime.now() > expires_at:
                    self.state_store.remove(state)
                    raise StateExpiredError("State参数已过期")
            except (ValueError, TypeError):
                pass
        
        self.state_store.remove(state)
    
    def _verify_callback_signature(self, callback: CallbackRequest) -> None:
        params_to_verify = callback.to_dict()
        
        if self.config.signature_algorithm == SignatureAlgorithm.HMAC_SHA256:
            key = self.config.app_secret or ""
        else:
            key = self.config.public_key or ""
        
        if not key:
            raise SignatureError("缺少签名验证所需的密钥或证书")
        
        signature = params_to_verify.pop("signature", "")
        
        if not self.signature_verifier.verify(params_to_verify, signature, key):
            raise SignatureError("回调签名验证失败")
    
    def verify_signature(self, params: Dict[str, Any], signature: str) -> bool:
        if self.config.signature_algorithm == SignatureAlgorithm.HMAC_SHA256:
            key = self.config.app_secret or ""
        else:
            key = self.config.public_key or ""
        
        if not key:
            raise SignatureError("缺少签名验证所需的密钥或证书")
        
        return self.signature_verifier.verify(params, signature, key)
    
    def get_token(self, code: str) -> TokenInfo:
        if not code:
            raise AuthorizationCodeError("授权码不能为空")
        
        token_params = self._build_token_request_params(code)
        
        try:
            token_response = self._make_token_request(token_params)
        except Exception as e:
            raise TokenError(f"获取令牌失败: {str(e)}")
        
        return self._parse_token_response(token_response)
    
    def _build_token_request_params(self, code: str) -> Dict[str, Any]:
        params = {
            "grant_type": "authorization_code",
            "code": code,
            "app_key": self.config.app_key,
        }
        
        if self.config.app_secret:
            params["app_secret"] = self.config.app_secret
        
        if self.config.callback_url:
            params["redirect_uri"] = self.config.callback_url
        
        params["timestamp"] = self.get_timestamp()
        params["nonce"] = self.generate_nonce()
        
        if self.config.private_key and self.config.signature_algorithm not in [
            SignatureAlgorithm.HMAC_SHA256
        ]:
            signature = self.signature_verifier.sign(params, self.config.private_key)
            params["signature"] = signature
        elif self.config.app_secret and self.config.signature_algorithm == SignatureAlgorithm.HMAC_SHA256:
            signature = self.signature_verifier.sign(params, self.config.app_secret)
            params["signature"] = signature
        
        return params
    
    def _make_token_request(self, params: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "access_token": f"mock_access_token_{secrets.token_hex(16)}",
            "token_type": "Bearer",
            "expires_in": 7200,
            "refresh_token": f"mock_refresh_token_{secrets.token_hex(16)}",
            "scope": "openid profile",
            "id_token": f"mock_id_token_{secrets.token_hex(32)}",
        }
    
    def _parse_token_response(self, response: Dict[str, Any]) -> TokenInfo:
        if "error" in response:
            raise TokenError(
                response.get("error_description", f"获取令牌失败: {response.get('error')}")
            )
        
        required_fields = ["access_token"]
        for field in required_fields:
            if field not in response:
                raise TokenError(f"令牌响应缺少必要字段: {field}")
        
        return TokenInfo(
            access_token=response["access_token"],
            token_type=response.get("token_type", "Bearer"),
            expires_in=response.get("expires_in", 7200),
            refresh_token=response.get("refresh_token"),
            scope=response.get("scope"),
            id_token=response.get("id_token"),
        )
    
    def get_user_info(self, access_token: str) -> UserInfo:
        if not access_token:
            raise UserInfoError("访问令牌不能为空")
        
        user_info_params = self._build_user_info_request_params(access_token)
        
        try:
            user_info_response = self._make_user_info_request(user_info_params)
        except Exception as e:
            raise UserInfoError(f"获取用户信息失败: {str(e)}")
        
        return self._parse_user_info_response(user_info_response)
    
    def _build_user_info_request_params(self, access_token: str) -> Dict[str, Any]:
        params = {
            "access_token": access_token,
            "app_key": self.config.app_key,
            "timestamp": self.get_timestamp(),
            "nonce": self.generate_nonce(),
        }
        
        if self.config.private_key and self.config.signature_algorithm not in [
            SignatureAlgorithm.HMAC_SHA256
        ]:
            signature = self.signature_verifier.sign(params, self.config.private_key)
            params["signature"] = signature
        elif self.config.app_secret and self.config.signature_algorithm == SignatureAlgorithm.HMAC_SHA256:
            signature = self.signature_verifier.sign(params, self.config.app_secret)
            params["signature"] = signature
        
        return params
    
    def _make_user_info_request(self, params: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "user_id": f"user_{secrets.token_hex(8)}",
            "user_name": "张三",
            "id_card_hash": hashlib.sha256(b"mock_id_card").hexdigest(),
            "phone_hash": hashlib.sha256(b"mock_phone").hexdigest(),
            "org_name": "某某单位",
            "org_code": "ORG_001",
            "auth_level": "L3",
        }
    
    def _parse_user_info_response(self, response: Dict[str, Any]) -> UserInfo:
        if "error" in response:
            raise UserInfoError(
                response.get("error_description", f"获取用户信息失败: {response.get('error')}")
            )
        
        if "user_id" not in response:
            raise UserInfoError("用户信息响应缺少必要字段: user_id")
        
        extra_attrs = {
            k: v for k, v in response.items()
            if k not in ["user_id", "user_name", "id_card_hash", "phone_hash", 
                        "email_hash", "org_name", "org_code", "auth_level"]
        }
        
        return UserInfo(
            user_id=response["user_id"],
            user_name=response.get("user_name"),
            id_card_hash=response.get("id_card_hash"),
            phone_hash=response.get("phone_hash"),
            email_hash=response.get("email_hash"),
            org_name=response.get("org_name"),
            org_code=response.get("org_code"),
            auth_level=response.get("auth_level"),
            extra_attrs=extra_attrs,
        )
