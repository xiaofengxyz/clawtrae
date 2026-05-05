import pytest
from unittest.mock import patch, MagicMock
import time

from src.auth import (
    AuthClient,
    AuthConfig,
    AuthRequest,
    CallbackRequest,
    AuthResponse,
    TokenInfo,
    UserInfo,
    SignatureVerifier,
)
from src.auth.base import AuthMode, SignatureAlgorithm
from src.auth.exceptions import (
    ConfigurationError,
    SignatureError,
    StateMismatchError,
    StateExpiredError,
    CallbackError,
    TokenError,
    UserInfoError,
)
from src.auth.signature import SignatureUtils, HMACSignatureVerifier
from src.auth.client import InMemoryStateStore


class TestAuthConfig:
    def test_valid_config(self):
        config = AuthConfig(
            app_key="test_app_key_123",
            auth_endpoint="https://auth.example.com/authorize",
            token_endpoint="https://auth.example.com/token",
            callback_url="https://myapp.example.com/callback",
        )
        assert config.validate() is True
        assert config.app_key == "test_app_key_123"
    
    def test_missing_app_key(self):
        with pytest.raises(ConfigurationError, match="app_key 不能为空"):
            config = AuthConfig(
                app_key="",
                auth_endpoint="https://auth.example.com/authorize",
            )
            config.validate()
    
    def test_oauth2_missing_auth_endpoint(self):
        with pytest.raises(ConfigurationError, match="auth_endpoint 不能为空"):
            config = AuthConfig(
                app_key="test_app_key_123",
                auth_mode=AuthMode.OAUTH2,
                token_endpoint="https://auth.example.com/token",
            )
            config.validate()
    
    def test_to_dict(self):
        config = AuthConfig(
            app_key="test_app_key_123",
            auth_endpoint="https://auth.example.com/authorize",
            token_endpoint="https://auth.example.com/token",
            callback_url="https://myapp.example.com/callback",
        )
        config_dict = config.to_dict()
        assert config_dict["app_key"] == "test_app_key_123"
        assert config_dict["auth_mode"] == "oauth2"
        assert config_dict["callback_url"] == "https://myapp.example.com/callback"


class TestSignatureUtils:
    def test_generate_sign_string(self):
        params = {
            "c": "value_c",
            "a": "value_a",
            "b": "value_b",
            "signature": "should_be_excluded",
        }
        sign_string = SignatureUtils.generate_sign_string(params)
        assert sign_string == "a=value_a&b=value_b&c=value_c"
    
    def test_generate_sign_string_with_none(self):
        params = {
            "a": "value_a",
            "b": None,
            "c": "",
            "d": "value_d",
        }
        sign_string = SignatureUtils.generate_sign_string(params)
        assert sign_string == "a=value_a&d=value_d"
    
    def test_generate_sign_string_custom_exclude(self):
        params = {
            "a": "value_a",
            "sign": "test_sign",
            "other": "value_other",
        }
        sign_string = SignatureUtils.generate_sign_string(params, exclude_keys=["sign", "other"])
        assert sign_string == "a=value_a"


class TestHMACSignatureVerifier:
    def setup_method(self):
        self.verifier = HMACSignatureVerifier("SHA256")
        self.secret = "test_secret_key_123456"
    
    def test_sign_and_verify(self):
        data = {
            "app_key": "test_app",
            "code": "auth_code_123",
            "timestamp": "1234567890",
            "nonce": "random_nonce",
        }
        
        signature = self.verifier.sign(data, self.secret)
        assert signature is not None
        assert len(signature) > 0
        
        result = self.verifier.verify(data, signature, self.secret)
        assert result is True
    
    def test_verify_wrong_signature(self):
        data = {
            "app_key": "test_app",
            "code": "auth_code_123",
        }
        
        result = self.verifier.verify(data, "wrong_signature", self.secret)
        assert result is False
    
    def test_verify_wrong_secret(self):
        data = {
            "app_key": "test_app",
            "code": "auth_code_123",
        }
        
        signature = self.verifier.sign(data, self.secret)
        result = self.verifier.verify(data, signature, "wrong_secret")
        assert result is False


class TestInMemoryStateStore:
    def setup_method(self):
        self.store = InMemoryStateStore()
    
    def test_store_and_retrieve(self):
        state = "test_state_123"
        value = {"nonce": "test_nonce", "redirect_uri": "https://example.com"}
        
        self.store.store(state, value, ttl_seconds=300)
        
        retrieved = self.store.retrieve(state)
        assert retrieved == value
    
    def test_retrieve_nonexistent(self):
        retrieved = self.store.retrieve("nonexistent_state")
        assert retrieved is None
    
    def test_remove(self):
        state = "test_state_123"
        value = {"nonce": "test_nonce"}
        
        self.store.store(state, value)
        assert self.store.retrieve(state) == value
        
        result = self.store.remove(state)
        assert result is True
        assert self.store.retrieve(state) is None
    
    def test_remove_nonexistent(self):
        result = self.store.remove("nonexistent_state")
        assert result is False


class TestAuthClient:
    def setup_method(self):
        self.config = AuthConfig(
            app_key="test_app_key_123",
            app_secret="test_app_secret_456",
            auth_mode=AuthMode.OAUTH2,
            signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
            auth_endpoint="https://auth.gov.example.com/authorize",
            token_endpoint="https://auth.gov.example.com/token",
            user_info_endpoint="https://auth.gov.example.com/userinfo",
            callback_url="https://myapp.example.com/auth/callback",
        )
        self.client = AuthClient(self.config)
    
    def test_generate_state(self):
        state1 = self.client.generate_state()
        state2 = self.client.generate_state()
        
        assert state1 is not None
        assert len(state1) > 0
        assert state1 != state2
    
    def test_generate_nonce(self):
        nonce1 = self.client.generate_nonce(16)
        nonce2 = self.client.generate_nonce(16)
        
        assert len(nonce1) == 16
        assert nonce1 != nonce2
    
    def test_get_timestamp(self):
        timestamp = self.client.get_timestamp()
        assert timestamp.isdigit()
        assert len(timestamp) >= 10
    
    def test_build_auth_url(self):
        request = AuthRequest(
            app_key=self.config.app_key,
            redirect_uri=self.config.callback_url,
            scope="openid profile",
        )
        
        auth_url = self.client.build_auth_url(request)
        
        assert auth_url.startswith(self.config.auth_endpoint)
        assert "app_key=test_app_key_123" in auth_url
        assert "redirect_uri=" in auth_url
        assert "state=" in auth_url
        assert "nonce=" in auth_url
    
    def test_handle_callback_success(self):
        state = self.client.generate_state()
        nonce = self.client.generate_nonce()
        
        self.client.state_store.store(
            state,
            {
                "nonce": nonce,
                "redirect_uri": self.config.callback_url,
                "created_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            },
        )
        
        callback_params = {
            "code": "test_auth_code_123456",
            "state": state,
        }
        
        response = self.client.handle_callback(callback_params)
        
        assert response.success is True
        assert response.code == "test_auth_code_123456"
        assert response.state == state
    
    def test_handle_callback_error(self):
        callback_params = {
            "error": "access_denied",
            "error_description": "用户拒绝授权",
        }
        
        with pytest.raises(CallbackError) as exc_info:
            self.client.handle_callback(callback_params)
        
        assert "用户拒绝授权" in str(exc_info.value)
        assert exc_info.value.error_code == "access_denied"
    
    def test_handle_callback_missing_code(self):
        callback_params = {
            "state": "some_state",
        }
        
        with pytest.raises(CallbackError, match="缺少授权码"):
            self.client.handle_callback(callback_params)
    
    def test_handle_callback_invalid_state(self):
        callback_params = {
            "code": "test_auth_code",
            "state": "invalid_state",
        }
        
        with pytest.raises(StateMismatchError):
            self.client.handle_callback(callback_params)
    
    def test_get_token_success(self):
        token_info = self.client.get_token("test_auth_code_123")
        
        assert token_info.access_token is not None
        assert token_info.access_token.startswith("mock_access_token_")
        assert token_info.token_type == "Bearer"
        assert token_info.expires_in == 7200
        assert token_info.is_expired is False
    
    def test_get_token_empty_code(self):
        with pytest.raises(Exception, match="授权码不能为空"):
            self.client.get_token("")
    
    def test_get_user_info_success(self):
        user_info = self.client.get_user_info("test_access_token_123")
        
        assert user_info.user_id is not None
        assert user_info.user_id.startswith("user_")
        assert user_info.user_name == "张三"
        assert user_info.auth_level == "L3"
    
    def test_get_user_info_empty_token(self):
        with pytest.raises(UserInfoError, match="访问令牌不能为空"):
            self.client.get_user_info("")


class TestSignatureVerificationFlow:
    def setup_method(self):
        self.config = AuthConfig(
            app_key="test_app_key",
            app_secret="test_app_secret",
            signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
            auth_endpoint="https://auth.example.com/authorize",
            token_endpoint="https://auth.example.com/token",
        )
        self.client = AuthClient(self.config)
        self.signature_verifier = SignatureVerifier(SignatureAlgorithm.HMAC_SHA256)
    
    def test_callback_signature_verification_flow(self):
        callback_data = {
            "code": "auth_code_123456",
            "state": "test_state",
            "app_key": self.config.app_key,
            "timestamp": self.client.get_timestamp(),
            "nonce": self.client.generate_nonce(),
        }
        
        signature = self.signature_verifier.sign(callback_data, self.config.app_secret)
        
        callback_with_signature = {**callback_data, "signature": signature}
        
        verify_params = {k: v for k, v in callback_with_signature.items() if k != "signature"}
        is_valid = self.signature_verifier.verify(
            verify_params,
            signature,
            self.config.app_secret,
        )
        
        assert is_valid is True
    
    def test_callback_signature_tampered(self):
        callback_data = {
            "code": "auth_code_123456",
            "state": "test_state",
            "app_key": self.config.app_key,
            "timestamp": self.client.get_timestamp(),
            "nonce": self.client.generate_nonce(),
        }
        
        signature = self.signature_verifier.sign(callback_data, self.config.app_secret)
        
        tampered_data = {**callback_data, "code": "tampered_code"}
        
        is_valid = self.signature_verifier.verify(
            tampered_data,
            signature,
            self.config.app_secret,
        )
        
        assert is_valid is False


class TestModels:
    def test_auth_request_to_dict(self):
        request = AuthRequest(
            app_key="test_app",
            redirect_uri="https://example.com/callback",
            response_type="code",
            scope="openid",
            extra_params={"custom_param": "custom_value"},
        )
        
        request_dict = request.to_dict()
        
        assert request_dict["app_key"] == "test_app"
        assert request_dict["redirect_uri"] == "https://example.com/callback"
        assert request_dict["response_type"] == "code"
        assert request_dict["scope"] == "openid"
        assert request_dict["custom_param"] == "custom_value"
    
    def test_callback_request_from_dict(self):
        data = {
            "code": "auth_code_123",
            "state": "test_state",
            "signature": "test_signature",
            "timestamp": "1234567890",
            "custom_field": "custom_value",
        }
        
        callback = CallbackRequest.from_dict(data)
        
        assert callback.code == "auth_code_123"
        assert callback.state == "test_state"
        assert callback.signature == "test_signature"
        assert callback.timestamp == "1234567890"
        assert callback.extra_params["custom_field"] == "custom_value"
    
    def test_token_info_is_expired(self):
        token = TokenInfo(
            access_token="test_token",
            expires_in=7200,
        )
        assert token.is_expired is False
        
        expired_token = TokenInfo(
            access_token="expired_token",
            expires_in=-1,
        )
        assert expired_token.is_expired is True
    
    def test_user_info_to_dict(self):
        user = UserInfo(
            user_id="user_123",
            user_name="张三",
            org_name="某某单位",
            extra_attrs={"employee_id": "EMP001"},
        )
        
        user_dict = user.to_dict()
        
        assert user_dict["user_id"] == "user_123"
        assert user_dict["user_name"] == "张三"
        assert user_dict["org_name"] == "某某单位"
        assert user_dict["employee_id"] == "EMP001"
