import os
from typing import Dict, Any, Optional
from dataclasses import dataclass, field
from pathlib import Path

from .base import BaseConfig, AuthMode, SignatureAlgorithm
from .exceptions import ConfigurationError


@dataclass
class AuthConfig(BaseConfig):
    app_key: str
    app_secret: Optional[str] = None
    auth_mode: AuthMode = AuthMode.OAUTH2
    signature_algorithm: SignatureAlgorithm = SignatureAlgorithm.RSA_SHA256
    
    auth_endpoint: str = ""
    token_endpoint: str = ""
    user_info_endpoint: str = ""
    callback_url: str = ""
    
    public_key: Optional[str] = None
    public_key_path: Optional[str] = None
    private_key: Optional[str] = None
    private_key_path: Optional[str] = None
    
    timeout: int = 30
    verify_ssl: bool = True
    state_expiry_seconds: int = 300
    nonce_length: int = 16
    
    extra_config: Dict[str, Any] = field(default_factory=dict)
    
    def __post_init__(self):
        if self.public_key_path and not self.public_key:
            self.public_key = self._load_key_from_path(self.public_key_path)
        if self.private_key_path and not self.private_key:
            self.private_key = self._load_key_from_path(self.private_key_path)
    
    @staticmethod
    def _load_key_from_path(path: str) -> str:
        key_path = Path(path)
        if not key_path.exists():
            raise ConfigurationError(f"密钥文件不存在: {path}")
        with open(key_path, "r", encoding="utf-8") as f:
            return f.read().strip()
    
    def validate(self) -> bool:
        if not self.app_key:
            raise ConfigurationError("app_key 不能为空")
        
        if self.auth_mode == AuthMode.OAUTH2:
            if not self.auth_endpoint:
                raise ConfigurationError("OAuth2 模式下 auth_endpoint 不能为空")
            if not self.token_endpoint:
                raise ConfigurationError("OAuth2 模式下 token_endpoint 不能为空")
        
        if self.signature_algorithm in [
            SignatureAlgorithm.RSA_SHA256,
            SignatureAlgorithm.RSA_SHA1,
            SignatureAlgorithm.SM2,
        ]:
            if not self.public_key and not self.public_key_path:
                raise ConfigurationError(
                    f"{self.signature_algorithm.value} 签名算法需要配置 public_key 或 public_key_path"
                )
        
        if self.callback_url and not self._is_valid_url(self.callback_url):
            raise ConfigurationError(f"无效的回调URL: {self.callback_url}")
        
        return True
    
    @staticmethod
    def _is_valid_url(url: str) -> bool:
        return url.startswith(("http://", "https://"))
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "app_key": self.app_key,
            "auth_mode": self.auth_mode.value,
            "signature_algorithm": self.signature_algorithm.value,
            "auth_endpoint": self.auth_endpoint,
            "token_endpoint": self.token_endpoint,
            "user_info_endpoint": self.user_info_endpoint,
            "callback_url": self.callback_url,
            "timeout": self.timeout,
            "verify_ssl": self.verify_ssl,
            "state_expiry_seconds": self.state_expiry_seconds,
            "nonce_length": self.nonce_length,
            **self.extra_config,
        }
    
    @classmethod
    def from_env(cls, prefix: str = "GOV_AUTH_") -> "AuthConfig":
        env_vars = {
            "app_key": os.getenv(f"{prefix}APP_KEY", ""),
            "app_secret": os.getenv(f"{prefix}APP_SECRET"),
            "auth_mode": os.getenv(f"{prefix}AUTH_MODE", "oauth2"),
            "signature_algorithm": os.getenv(f"{prefix}SIGNATURE_ALGORITHM", "RSA-SHA256"),
            "auth_endpoint": os.getenv(f"{prefix}AUTH_ENDPOINT", ""),
            "token_endpoint": os.getenv(f"{prefix}TOKEN_ENDPOINT", ""),
            "user_info_endpoint": os.getenv(f"{prefix}USER_INFO_ENDPOINT", ""),
            "callback_url": os.getenv(f"{prefix}CALLBACK_URL", ""),
            "public_key": os.getenv(f"{prefix}PUBLIC_KEY"),
            "public_key_path": os.getenv(f"{prefix}PUBLIC_KEY_PATH"),
            "private_key": os.getenv(f"{prefix}PRIVATE_KEY"),
            "private_key_path": os.getenv(f"{prefix}PRIVATE_KEY_PATH"),
            "timeout": int(os.getenv(f"{prefix}TIMEOUT", "30")),
            "verify_ssl": os.getenv(f"{prefix}VERIFY_SSL", "true").lower() == "true",
            "state_expiry_seconds": int(os.getenv(f"{prefix}STATE_EXPIRY_SECONDS", "300")),
            "nonce_length": int(os.getenv(f"{prefix}NONCE_LENGTH", "16")),
        }
        
        try:
            auth_mode = AuthMode(env_vars["auth_mode"])
        except ValueError:
            raise ConfigurationError(f"不支持的认证模式: {env_vars['auth_mode']}")
        
        try:
            signature_algorithm = SignatureAlgorithm(env_vars["signature_algorithm"])
        except ValueError:
            raise ConfigurationError(f"不支持的签名算法: {env_vars['signature_algorithm']}")
        
        return cls(
            app_key=env_vars["app_key"],
            app_secret=env_vars["app_secret"],
            auth_mode=auth_mode,
            signature_algorithm=signature_algorithm,
            auth_endpoint=env_vars["auth_endpoint"],
            token_endpoint=env_vars["token_endpoint"],
            user_info_endpoint=env_vars["user_info_endpoint"],
            callback_url=env_vars["callback_url"],
            public_key=env_vars["public_key"],
            public_key_path=env_vars["public_key_path"],
            private_key=env_vars["private_key"],
            private_key_path=env_vars["private_key_path"],
            timeout=env_vars["timeout"],
            verify_ssl=env_vars["verify_ssl"],
            state_expiry_seconds=env_vars["state_expiry_seconds"],
            nonce_length=env_vars["nonce_length"],
        )
