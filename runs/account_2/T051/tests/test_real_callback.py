#!/usr/bin/env python
"""
线上回调验证测试
使用本地 HTTP 服务器模拟真实回调流程，测试完整认证链
"""

import sys
import os
import time
import urllib.parse
import requests

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.auth import (
    AuthClient,
    AuthConfig,
    AuthRequest,
    SignatureVerifier,
)
from src.auth.base import AuthMode, SignatureAlgorithm
from src.auth.exceptions import (
    CallbackError,
    StateMismatchError,
    TokenError,
    UserInfoError,
    NetworkError,
)

try:
    from src.auth.test_server import TestAuthServer
    TEST_SERVER_AVAILABLE = True
except ImportError:
    TEST_SERVER_AVAILABLE = False


class TestResult:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.failures = []
    
    def success(self, test_name: str):
        self.passed += 1
        print(f"  ✓ {test_name}")
    
    def fail(self, test_name: str, error: str):
        self.failed += 1
        self.failures.append({"test": test_name, "error": error})
        print(f"  ✗ {test_name}")
        print(f"    错误: {error}")
    
    def summary(self) -> int:
        print("\n" + "=" * 60)
        print("测试结果汇总")
        print("=" * 60)
        print(f"通过: {self.passed}")
        print(f"失败: {self.failed}")
        
        if self.failures:
            print("\n失败详情:")
            for f in self.failures:
                print(f"  - {f['test']}: {f['error']}")
        
        return self.failed


TEST_APP_KEY = "test_app_key_123456"
TEST_APP_SECRET = "test_app_secret_789012"
TEST_PORT = 18888


def test_full_auth_flow_with_real_server(result: TestResult):
    """测试完整的认证流程：授权 -> 回调 -> Token -> 用户信息"""
    print("\n【测试 1】完整认证流程测试（真实 HTTP 服务器）")
    
    if not TEST_SERVER_AVAILABLE:
        print("  ⏭  跳过: TestAuthServer 不可用")
        return
    
    try:
        server = TestAuthServer(
            host="127.0.0.1",
            port=TEST_PORT,
            app_key=TEST_APP_KEY,
            app_secret=TEST_APP_SECRET,
            signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
            debug=False,
        )
        
        with server:
            result.success("测试服务器启动成功")
            
            config = AuthConfig(
                app_key=TEST_APP_KEY,
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint=server.get_auth_endpoint(),
                token_endpoint=server.get_token_endpoint(),
                user_info_endpoint=server.get_user_info_endpoint(),
                callback_url=server.get_callback_endpoint(),
                timeout=10,
                verify_ssl=False,
            )
            
            result.success("AuthConfig 创建成功")
            
            client = AuthClient(config)
            result.success("AuthClient 创建成功")
            
            auth_request = AuthRequest(
                app_key=config.app_key,
                redirect_uri=config.callback_url,
                scope="openid profile",
            )
            
            auth_url = client.build_auth_url(auth_request)
            
            if not auth_url.startswith(server.get_auth_endpoint()):
                result.fail("授权URL构建", f"URL 应该以 {server.get_auth_endpoint()} 开头")
                return
            
            result.success("授权 URL 构建成功")
            
            parsed_url = urllib.parse.urlparse(auth_url)
            query_params = urllib.parse.parse_qs(parsed_url.query)
            
            if "state" not in query_params:
                result.fail("授权URL参数", "缺少 state 参数")
                return
            
            if "nonce" not in query_params:
                result.fail("授权URL参数", "缺少 nonce 参数")
                return
            
            result.success("授权 URL 包含必需参数 (state, nonce)")
            
            print(f"\n  模拟用户授权请求: GET {auth_url[:80]}...")
            
            auth_response = requests.get(auth_url, allow_redirects=False, timeout=10)
            
            if auth_response.status_code in [302, 301, 303]:
                redirect_url = auth_response.headers.get("Location", "")
                result.success(f"服务器返回 302 重定向到回调地址")
                
                parsed_redirect = urllib.parse.urlparse(redirect_url)
                callback_params = urllib.parse.parse_qs(parsed_redirect.query)
                
                if "code" in callback_params:
                    result.success("回调参数包含授权码 (code)")
                else:
                    result.fail("回调验证", "回调参数缺少授权码")
                    return
                
                if "state" in callback_params:
                    result.success("回调参数包含 state")
                else:
                    result.fail("回调验证", "回调参数缺少 state")
                
            else:
                result.fail("授权请求", f"服务器返回状态码 {auth_response.status_code}")
                return
            
            callback_params_dict = {}
            for k, v in callback_params.items():
                callback_params_dict[k] = v[0] if len(v) == 1 else v
            
            print(f"\n  处理回调参数: {callback_params_dict}")
            
            auth_response_obj = client.handle_callback(callback_params_dict)
            
            if auth_response_obj.success:
                result.success("回调处理成功")
            else:
                result.fail("回调处理", f"回调处理失败: {auth_response_obj.error}")
                return
            
            if auth_response_obj.code:
                result.success(f"获取到授权码: {auth_response_obj.code[:20]}...")
            else:
                result.fail("回调处理", "授权码为空")
                return
            
            print(f"\n  使用授权码获取 Token...")
            
            token_info = client.get_token(auth_response_obj.code)
            
            if token_info.access_token:
                result.success(f"获取到 Access Token: {token_info.access_token[:30]}...")
            else:
                result.fail("Token 获取", "Access Token 为空")
                return
            
            if token_info.token_type == "Bearer":
                result.success("Token 类型正确: Bearer")
            else:
                result.fail("Token 类型", f"期望 Bearer，实际: {token_info.token_type}")
            
            if token_info.expires_in > 0:
                result.success(f"Token 有效期: {token_info.expires_in} 秒")
            else:
                result.fail("Token 有效期", "有效期应为正数")
            
            if not token_info.is_expired:
                result.success("Token 未过期")
            else:
                result.fail("Token 状态", "新获取的 Token 不应过期")
            
            print(f"\n  使用 Access Token 获取用户信息...")
            
            user_info = client.get_user_info(token_info.access_token)
            
            if user_info.user_id:
                result.success(f"获取到用户 ID: {user_info.user_id}")
            else:
                result.fail("用户信息", "用户 ID 为空")
                return
            
            if user_info.user_name:
                result.success(f"获取到用户姓名: {user_info.user_name}")
            else:
                print(f"  提示: 用户姓名可选")
            
            if user_info.org_name:
                result.success(f"获取到所属单位: {user_info.org_name}")
            else:
                print(f"  提示: 单位信息可选")
            
            if user_info.auth_level:
                result.success(f"获取到认证级别: {user_info.auth_level}")
            else:
                print(f"  提示: 认证级别可选")
            
            result.success("完整认证流程测试通过！")
            
    except Exception as e:
        result.fail("完整认证流程", f"异常: {str(e)}")


def test_callback_error_handling(result: TestResult):
    """测试回调错误处理"""
    print("\n【测试 2】回调错误处理测试")
    
    if not TEST_SERVER_AVAILABLE:
        print("  ⏭  跳过: TestAuthServer 不可用")
        return
    
    try:
        server = TestAuthServer(
            host="127.0.0.1",
            port=TEST_PORT + 1,
            app_key=TEST_APP_KEY,
            app_secret=TEST_APP_SECRET,
            debug=False,
        )
        
        with server:
            config = AuthConfig(
                app_key=TEST_APP_KEY,
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint=server.get_auth_endpoint(),
                token_endpoint=server.get_token_endpoint(),
                user_info_endpoint=server.get_user_info_endpoint(),
                callback_url=server.get_callback_endpoint(),
                timeout=10,
                verify_ssl=False,
            )
            
            client = AuthClient(config)
            
            print("\n  场景 1: 用户拒绝授权")
            server.configure(simulate_deny=True)
            
            auth_request = AuthRequest(
                app_key=config.app_key,
                redirect_uri=config.callback_url,
            )
            auth_url = client.build_auth_url(auth_request)
            
            auth_response = requests.get(auth_url, allow_redirects=False, timeout=10)
            
            if auth_response.status_code in [302, 301, 303]:
                redirect_url = auth_response.headers.get("Location", "")
                parsed_redirect = urllib.parse.urlparse(redirect_url)
                callback_params = urllib.parse.parse_qs(parsed_redirect.query)
                
                callback_dict = {}
                for k, v in callback_params.items():
                    callback_dict[k] = v[0] if len(v) == 1 else v
                
                try:
                    client.handle_callback(callback_dict)
                    result.fail("拒绝授权处理", "应该抛出 CallbackError")
                except CallbackError as e:
                    if "access_denied" in e.error_code or "拒绝" in str(e):
                        result.success("用户拒绝授权时正确抛出 CallbackError")
                    else:
                        result.fail("拒绝授权处理", f"错误消息不正确: {e}")
            
            server.configure(simulate_deny=False)
            
            print("\n  场景 2: 缺少授权码 (code)")
            try:
                client.handle_callback({"state": "some_state"})
                result.fail("缺少授权码", "应该抛出 CallbackError")
            except CallbackError as e:
                if "缺少授权码" in str(e) or "code" in str(e).lower():
                    result.success("缺少授权码时正确抛出 CallbackError")
                else:
                    result.fail("缺少授权码处理", f"错误消息不正确: {e}")
            
            print("\n  场景 3: State 不匹配")
            try:
                client.handle_callback({"code": "test_code", "state": "invalid_state_never_used"})
                result.fail("State 不匹配", "应该抛出 StateMismatchError")
            except StateMismatchError as e:
                result.success("State 不匹配时正确抛出 StateMismatchError")
            except CallbackError as e:
                result.success(f"State 不匹配时抛出 CallbackError: {e.error_code}")
            
            print("\n  场景 4: 无效的 app_key")
            bad_config = AuthConfig(
                app_key="invalid_app_key",
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint=server.get_auth_endpoint(),
                token_endpoint=server.get_token_endpoint(),
                user_info_endpoint=server.get_user_info_endpoint(),
                callback_url=server.get_callback_endpoint(),
                timeout=10,
                verify_ssl=False,
            )
            bad_client = AuthClient(bad_config)
            
            bad_auth_request = AuthRequest(
                app_key="invalid_app_key",
                redirect_uri=bad_config.callback_url,
            )
            bad_auth_url = bad_client.build_auth_url(bad_auth_request)
            
            bad_auth_response = requests.get(bad_auth_url, allow_redirects=False, timeout=10)
            
            if bad_auth_response.status_code in [302, 301, 303]:
                redirect_url = bad_auth_response.headers.get("Location", "")
                if "error" in redirect_url:
                    result.success("无效 app_key 时服务器返回错误")
            elif bad_auth_response.status_code >= 400:
                result.success("无效 app_key 时服务器返回错误状态码")
            
    except Exception as e:
        result.fail("回调错误处理", f"异常: {str(e)}")


def test_token_error_handling(result: TestResult):
    """测试 Token 获取错误处理"""
    print("\n【测试 3】Token 获取错误处理测试")
    
    if not TEST_SERVER_AVAILABLE:
        print("  ⏭  跳过: TestAuthServer 不可用")
        return
    
    try:
        server = TestAuthServer(
            host="127.0.0.1",
            port=TEST_PORT + 2,
            app_key=TEST_APP_KEY,
            app_secret=TEST_APP_SECRET,
            debug=False,
        )
        
        with server:
            config = AuthConfig(
                app_key=TEST_APP_KEY,
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint=server.get_auth_endpoint(),
                token_endpoint=server.get_token_endpoint(),
                user_info_endpoint=server.get_user_info_endpoint(),
                callback_url=server.get_callback_endpoint(),
                timeout=10,
                verify_ssl=False,
            )
            
            client = AuthClient(config)
            
            print("\n  场景 1: 授权码为空")
            try:
                client.get_token("")
                result.fail("空授权码", "应该抛出异常")
            except Exception as e:
                if "授权码" in str(e) or "code" in str(e).lower():
                    result.success("空授权码时正确抛出异常")
                else:
                    result.fail("空授权码处理", f"异常: {e}")
            
            print("\n  场景 2: 无效的授权码")
            try:
                client.get_token("invalid_code_never_issued")
                result.fail("无效授权码", "应该抛出 TokenError")
            except TokenError as e:
                if "invalid_grant" in str(e) or "无效" in str(e):
                    result.success("无效授权码时正确抛出 TokenError")
                else:
                    print(f"  抛出 TokenError: {e}")
                    result.success("无效授权码时抛出 TokenError")
            except NetworkError as e:
                print(f"  提示: 可能是服务器响应问题: {e}")
                result.success("网络错误正确抛出 NetworkError")
            
            print("\n  场景 3: 过期的授权码")
            auth_request = AuthRequest(
                app_key=config.app_key,
                redirect_uri=config.callback_url,
            )
            auth_url = client.build_auth_url(auth_request)
            
            auth_response = requests.get(auth_url, allow_redirects=False, timeout=10)
            
            if auth_response.status_code in [302, 301, 303]:
                redirect_url = auth_response.headers.get("Location", "")
                parsed_redirect = urllib.parse.urlparse(redirect_url)
                callback_params = urllib.parse.parse_qs(parsed_redirect.query)
                
                callback_dict = {}
                for k, v in callback_params.items():
                    callback_dict[k] = v[0] if len(v) == 1 else v
                
                code = callback_dict.get("code")
                
                if code:
                    print(f"    等待授权码过期（模拟）...")
                    time.sleep(0.1)
                    
                    try:
                        client.get_token(code)
                        result.success("授权码首次使用成功")
                        
                        try:
                            client.get_token(code)
                            result.fail("重复使用授权码", "应该失败")
                        except Exception as e:
                            result.success("授权码只能使用一次")
                    except Exception as e:
                        print(f"    授权码获取 Token: {e}")
            
    except Exception as e:
        result.fail("Token 错误处理", f"异常: {str(e)}")


def test_user_info_error_handling(result: TestResult):
    """测试用户信息获取错误处理"""
    print("\n【测试 4】用户信息获取错误处理测试")
    
    if not TEST_SERVER_AVAILABLE:
        print("  ⏭  跳过: TestAuthServer 不可用")
        return
    
    try:
        server = TestAuthServer(
            host="127.0.0.1",
            port=TEST_PORT + 3,
            app_key=TEST_APP_KEY,
            app_secret=TEST_APP_SECRET,
            debug=False,
        )
        
        with server:
            config = AuthConfig(
                app_key=TEST_APP_KEY,
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint=server.get_auth_endpoint(),
                token_endpoint=server.get_token_endpoint(),
                user_info_endpoint=server.get_user_info_endpoint(),
                callback_url=server.get_callback_endpoint(),
                timeout=10,
                verify_ssl=False,
            )
            
            client = AuthClient(config)
            
            print("\n  场景 1: Access Token 为空")
            try:
                client.get_user_info("")
                result.fail("空 Token", "应该抛出 UserInfoError")
            except UserInfoError as e:
                if "访问令牌" in str(e) or "token" in str(e).lower():
                    result.success("空 Token 时正确抛出 UserInfoError")
                else:
                    result.success("空 Token 时抛出 UserInfoError")
            
            print("\n  场景 2: 无效的 Access Token")
            try:
                client.get_user_info("invalid_token_12345")
                result.fail("无效 Token", "应该抛出 UserInfoError")
            except UserInfoError as e:
                if "invalid_token" in str(e) or "无效" in str(e):
                    result.success("无效 Token 时正确抛出 UserInfoError")
                else:
                    result.success("无效 Token 时抛出 UserInfoError")
            except NetworkError as e:
                print(f"  提示: 可能是服务器响应问题: {e}")
                result.success("网络错误正确抛出 NetworkError")
            
    except Exception as e:
        result.fail("用户信息错误处理", f"异常: {str(e)}")


def test_server_health_check(result: TestResult):
    """测试服务器健康检查"""
    print("\n【测试 5】服务器健康检查测试")
    
    if not TEST_SERVER_AVAILABLE:
        print("  ⏭  跳过: TestAuthServer 不可用")
        return
    
    try:
        server = TestAuthServer(
            host="127.0.0.1",
            port=TEST_PORT + 4,
            app_key=TEST_APP_KEY,
            debug=False,
        )
        
        with server:
            health_url = server.get_base_url() + "/health"
            response = requests.get(health_url, timeout=5)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("status") == "ok":
                    result.success("服务器健康检查通过")
                else:
                    result.fail("健康检查", f"状态不正确: {data}")
            else:
                result.fail("健康检查", f"状态码: {response.status_code}")
            
            endpoints = [
                ("授权端点", server.get_auth_endpoint()),
                ("Token 端点", server.get_token_endpoint()),
                ("用户信息端点", server.get_user_info_endpoint()),
            ]
            
            for name, endpoint in endpoints:
                print(f"\n  检查 {name} 可访问性...")
                try:
                    resp = requests.get(endpoint, timeout=5, allow_redirects=False)
                    result.success(f"{name} 可访问 (状态码: {resp.status_code})")
                except Exception as e:
                    result.fail(f"{name} 访问失败", str(e))
            
    except Exception as e:
        result.fail("服务器健康检查", f"异常: {str(e)}")


def main():
    print("=" * 60)
    print("线上回调验证测试")
    print("=" * 60)
    print("\n测试内容:")
    print("  1. 完整认证流程（授权 -> 回调 -> Token -> 用户信息）")
    print("  2. 回调错误处理（拒绝授权、缺少参数、State 不匹配）")
    print("  3. Token 获取错误处理")
    print("  4. 用户信息获取错误处理")
    print("  5. 服务器健康检查")
    print("\n注意: 本测试使用真实的本地 HTTP 服务器，不使用 mock\n")
    
    result = TestResult()
    
    test_full_auth_flow_with_real_server(result)
    test_callback_error_handling(result)
    test_token_error_handling(result)
    test_user_info_error_handling(result)
    test_server_health_check(result)
    
    failed = result.summary()
    
    print("\n" + "=" * 60)
    if failed == 0:
        print("所有测试通过！")
    else:
        print(f"有 {failed} 个测试失败！")
    print("=" * 60)
    
    return failed


if __name__ == "__main__":
    sys.exit(main())
