class AuthError(Exception):
    def __init__(self, message: str, error_code: str = "AUTH_ERROR"):
        super().__init__(message)
        self.message = message
        self.error_code = error_code
    
    def __str__(self) -> str:
        return f"[{self.error_code}] {self.message}"
    
    def to_dict(self) -> dict:
        return {
            "error": self.error_code,
            "error_description": self.message,
        }


class ConfigurationError(AuthError):
    def __init__(self, message: str):
        super().__init__(message, "CONFIGURATION_ERROR")


class SignatureError(AuthError):
    def __init__(self, message: str = "签名验证失败"):
        super().__init__(message, "SIGNATURE_ERROR")


class CallbackError(AuthError):
    def __init__(self, message: str, error_code: str = "CALLBACK_ERROR"):
        super().__init__(message, error_code)


class TokenError(AuthError):
    def __init__(self, message: str):
        super().__init__(message, "TOKEN_ERROR")


class NetworkError(AuthError):
    def __init__(self, message: str):
        super().__init__(message, "NETWORK_ERROR")


class StateMismatchError(CallbackError):
    def __init__(self, message: str = "State参数不匹配"):
        super().__init__(message, "STATE_MISMATCH")


class StateExpiredError(CallbackError):
    def __init__(self, message: str = "State参数已过期"):
        super().__init__(message, "STATE_EXPIRED")


class AuthorizationCodeError(CallbackError):
    def __init__(self, message: str = "授权码无效或已过期"):
        super().__init__(message, "AUTHORIZATION_CODE_ERROR")


class UserInfoError(AuthError):
    def __init__(self, message: str):
        super().__init__(message, "USER_INFO_ERROR")
