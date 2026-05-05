#!/usr/bin/env python
"""
真实 HTTP 联调验证脚本
用于验证修复后的 AuthClient 能够发起真实的网络请求
"""

from src.auth import (
    AuthClient,
    AuthConfig,
)
from src.auth.base import AuthMode, SignatureAlgorithm
from src.auth.exceptions import (
    NetworkError,
    TokenError,
    UserInfoError,
    ConfigurationError,
)


def test_missing_endpoint_config():
    """测试缺少 endpoint 配置时抛出 ConfigurationError"""
    print("\n" + "=" * 60)
    print("测试 1: 缺少 endpoint 配置验证")
    print("=" * 60)
    
    print("\n尝试创建缺少 token_endpoint 的配置...")
    try:
        config = AuthConfig(
            app_key="test_app_key_123",
            app_secret="test_app_secret_456",
            auth_mode=AuthMode.OAUTH2,
            signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
            auth_endpoint="https://auth.example.com/authorize",
            token_endpoint="",
            user_info_endpoint="",
            callback_url="https://myapp.example.com/callback",
        )
        client = AuthClient(config)
        print("✗ 未抛出预期的 ConfigurationError")
    except ConfigurationError as e:
        print(f"✓ 正确抛出 ConfigurationError: {e.message}")
        print(f"  错误码: {e.error_code}")
        print("  这表明配置验证在初始化时就已执行，不会等到实际请求时才发现问题")


def test_network_error_handling():
    """测试网络错误的正确区分"""
    print("\n" + "=" * 60)
    print("测试 2: 网络错误类型区分验证")
    print("=" * 60)
    
    config = AuthConfig(
        app_key="test_app_key_123",
        app_secret="test_app_secret_456",
        auth_mode=AuthMode.OAUTH2,
        signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
        auth_endpoint="https://auth.example.com/authorize",
        token_endpoint="https://nonexistent-domain-invalid-12345.com/token",
        user_info_endpoint="https://nonexistent-domain-invalid-12345.com/userinfo",
        callback_url="https://myapp.example.com/callback",
    )
    
    client = AuthClient(config)
    
    print("\n尝试连接不存在的域名 (token_endpoint)...")
    try:
        client.get_token("test_code")
    except NetworkError as e:
        print(f"✓ 正确抛出 NetworkError: {e.message}")
        print(f"  错误码: {e.error_code}")
        print("  这表明代码正在发起真实的 HTTP 请求，而不是返回 mock 数据")
    except TokenError as e:
        print(f"  抛出 TokenError (可能是 HTTP 错误): {e.message}")
    except Exception as e:
        print(f"✗ 抛出了意外的异常类型: {type(e).__name__}: {e}")
    
    print("\n尝试连接不存在的域名 (user_info_endpoint)...")
    try:
        client.get_user_info("test_token")
    except NetworkError as e:
        print(f"✓ 正确抛出 NetworkError: {e.message}")
        print(f"  错误码: {e.error_code}")
        print("  这表明代码正在发起真实的 HTTP 请求，而不是返回 mock 数据")
    except UserInfoError as e:
        print(f"  抛出 UserInfoError (可能是 HTTP 错误): {e.message}")
    except Exception as e:
        print(f"✗ 抛出了意外的异常类型: {type(e).__name__}: {e}")


def test_error_hierarchy():
    """验证异常继承关系"""
    print("\n" + "=" * 60)
    print("测试 3: 异常类型继承关系验证")
    print("=" * 60)
    
    from src.auth.exceptions import AuthError
    
    print(f"NetworkError 是 AuthError 的子类: {issubclass(NetworkError, AuthError)}")
    print(f"TokenError 是 AuthError 的子类: {issubclass(TokenError, AuthError)}")
    print(f"UserInfoError 是 AuthError 的子类: {issubclass(UserInfoError, AuthError)}")
    print(f"ConfigurationError 是 AuthError 的子类: {issubclass(ConfigurationError, AuthError)}")
    
    print("\n异常类型区分说明:")
    print("  - NetworkError: 网络层面错误 (连接失败、超时、SSL错误)")
    print("  - TokenError: Token 业务错误 (HTTP 4xx/5xx、响应格式错误)")
    print("  - UserInfoError: 用户信息业务错误")
    print("  - ConfigurationError: 配置错误")


def print_production_integration_guide():
    """打印生产联调指南"""
    print("\n" + "=" * 60)
    print("生产联调指南")
    print("=" * 60)
    
    print("""
【修复内容总结】
1. 移除了 mock 数据返回，实现了真实的 HTTP 请求
2. 使用配置中的 token_endpoint 和 user_info_endpoint
3. 正确使用 timeout、verify_ssl 配置参数
4. 区分了网络错误 (NetworkError) 和业务错误 (TokenError/UserInfoError)
5. 移除了简单的 try/except 掩盖，让错误类型更明确

【真实联调步骤】

1. 配置正确的端点:
   config = AuthConfig(
       app_key="你的真实app_key",
       app_secret="你的真实app_secret",  # 或配置 private_key/public_key
       auth_mode=AuthMode.OAUTH2,
       signature_algorithm=SignatureAlgorithm.HMAC_SHA256,  # 或 RSA_SHA256
       auth_endpoint="https://真实认证服务器/authorize",
       token_endpoint="https://真实认证服务器/token",
       user_info_endpoint="https://真实认证服务器/userinfo",
       callback_url="https://你的应用/callback",
       timeout=30,  # 可选，默认30秒
       verify_ssl=True,  # 生产环境建议为 True
   )

2. 构建授权URL并引导用户授权:
   auth_request = AuthRequest(
       app_key=config.app_key,
       redirect_uri=config.callback_url,
       scope="openid profile",
   )
   auth_url = client.build_auth_url(auth_request)
   # 重定向用户到 auth_url

3. 处理回调获取授权码:
   # 用户授权后，回调到你的 callback_url，携带 code 参数
   callback_params = {"code": "用户授权后返回的code", "state": "state值"}
   auth_response = client.handle_callback(callback_params)
   code = auth_response.code

4. 使用授权码获取 Token (真实 HTTP POST 请求):
   token_info = client.get_token(code)
   # 此时会发起真实的 POST 请求到 token_endpoint
   # token_info.access_token 包含真实的访问令牌

5. 使用 Token 获取用户信息 (真实 HTTP GET 请求):
   user_info = client.get_user_info(token_info.access_token)
   # 此时会发起真实的 GET 请求到 user_info_endpoint
   # 携带 Bearer token 认证头

【异常处理示例】
try:
    token_info = client.get_token(code)
except NetworkError as e:
    # 网络问题: 连接失败、超时、SSL错误
    print(f"网络错误: {e.message}")
    # 可以重试或提示用户检查网络
except ConfigurationError as e:
    # 配置问题: 缺少 endpoint
    print(f"配置错误: {e.message}")
except TokenError as e:
    # 业务错误: 授权码无效、HTTP 4xx/5xx
    print(f"Token 错误: {e.message}")
    # 需要用户重新授权

【验证修复的方法】
1. 运行本脚本: python verify_real_http.py
2. 观察是否抛出 NetworkError (而不是返回 mock 数据)
3. 如果配置真实的 endpoint，会得到真实的响应或业务错误
""")


if __name__ == "__main__":
    test_missing_endpoint_config()
    test_network_error_handling()
    test_error_hierarchy()
    print_production_integration_guide()
    
    print("\n" + "=" * 60)
    print("验证完成!")
    print("=" * 60)
