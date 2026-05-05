from abc import ABC, abstractmethod
from typing import Dict, Any, Optional
from dataclasses import dataclass
from enum import Enum


class AuthMode(Enum):
    OAUTH2 = "oauth2"
    SAML = "saml"
    CUSTOM = "custom"


class SignatureAlgorithm(Enum):
    RSA_SHA256 = "RSA-SHA256"
    RSA_SHA1 = "RSA-SHA1"
    SM2 = "SM2"
    HMAC_SHA256 = "HMAC-SHA256"


@dataclass
class BaseAuthRequest:
    app_key: str
    timestamp: str
    nonce: str
    state: Optional[str] = None
    redirect_uri: Optional[str] = None
    extra_params: Optional[Dict[str, Any]] = None


@dataclass
class BaseAuthResponse:
    success: bool
    code: str
    message: str
    data: Optional[Dict[str, Any]] = None


class BaseAuthClient(ABC):
    @abstractmethod
    def build_auth_url(self, request: BaseAuthRequest) -> str:
        pass

    @abstractmethod
    def handle_callback(self, callback_params: Dict[str, Any]) -> BaseAuthResponse:
        pass

    @abstractmethod
    def verify_signature(self, params: Dict[str, Any], signature: str) -> bool:
        pass

    @abstractmethod
    def get_token(self, code: str) -> Dict[str, Any]:
        pass

    @abstractmethod
    def get_user_info(self, access_token: str) -> Dict[str, Any]:
        pass


class BaseSignatureVerifier(ABC):
    @abstractmethod
    def verify(self, data: Dict[str, Any], signature: str, public_key: str) -> bool:
        pass

    @abstractmethod
    def sign(self, data: Dict[str, Any], private_key: str) -> str:
        pass


class BaseConfig(ABC):
    @abstractmethod
    def validate(self) -> bool:
        pass

    @abstractmethod
    def to_dict(self) -> Dict[str, Any]:
        pass
