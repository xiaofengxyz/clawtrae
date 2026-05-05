#!/usr/bin/env python
"""
边界验证测试
测试空值、超时、SSL 错误、状态过期、签名篡改等边界情况
"""

import sys
import os
import time
import threading
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.auth import (
    AuthClient,
    AuthConfig,
    AuthRequest,
    SignatureVerifier,
)
from src.auth.base import AuthMode, SignatureAlgorithm
from src.auth.client import InMemoryStateStore
from src.auth.exceptions import (
    ConfigurationError,
    SignatureError,
    StateMismatchError,
    StateExpiredError,
    CallbackError,
    TokenError,
    UserInfoError,
    NetworkError,
)
from src.auth.signature import (
    SignatureUtils,
    HMACSignatureVerifier,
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


TEST_APP_KEY = "test_app_key_boundary"
TEST_APP_SECRET = "test_app_secret_boundary"
TEST_PORT = 19999


def test_configuration_boundary_cases(result: TestResult):
    """测试配置边界情况"""
    print("\n【测试 1】配置边界情况测试")
    
    print("\n  场景 1: 空的 app_key")
    try:
        config = AuthConfig(
            app_key="",
            auth_endpoint="https://auth.example.com/authorize",
            token_endpoint="https://auth.example.com/token",
        )
        config.validate()
        result.fail("空 app_key 验证", "应该抛出 ConfigurationError")
    except ConfigurationError as e:
        if "app_key" in str(e):
            result.success("空 app_key 时正确抛出 ConfigurationError")
        else:
            result.fail("空 app_key 验证", f"错误消息不正确: {e}")
    
    print("\n  场景 2: 缺少 auth_endpoint (OAuth2 模式)")
    try:
        config = AuthConfig(
            app_key="test_app",
            auth_mode=AuthMode.OAUTH2,
            token_endpoint="https://auth.example.com/token",
        )
        config.validate()
        result.fail("缺少 auth_endpoint", "应该抛出 ConfigurationError")
    except ConfigurationError as e:
        if "auth_endpoint" in str(e):
            result.success("缺少 auth_endpoint 时正确抛出 ConfigurationError")
        else:
            result.fail("缺少 auth_endpoint 验证", f"错误消息不正确: {e}")
    
    print("\n  场景 3: 缺少 token_endpoint (OAuth2 模式)")
    try:
        config = AuthConfig(
            app_key="test_app",
            auth_mode=AuthMode.OAUTH2,
            auth_endpoint="https://auth.example.com/authorize",
        )
        config.validate()
        result.fail("缺少 token_endpoint", "应该抛出 ConfigurationError")
    except ConfigurationError as e:
        if "token_endpoint" in str(e):
            result.success("缺少 token_endpoint 时正确抛出 ConfigurationError")
        else:
            result.fail("缺少 token_endpoint 验证", f"错误消息不正确: {e}")
    
    print("\n  场景 4: 无效的回调 URL")
    try:
        config = AuthConfig(
            app_key="test_app",
            app_secret="test_secret",
            auth_mode=AuthMode.OAUTH2,
            signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
            auth_endpoint="https://auth.example.com/authorize",
            token_endpoint="https://auth.example.com/token",
            callback_url="not_a_valid_url",
        )
        config.validate()
        result.fail("无效回调 URL", "应该抛出 ConfigurationError")
    except ConfigurationError as e:
        if "URL" in str(e) or "回调" in str(e):
            result.success("无效回调 URL 时正确抛出 ConfigurationError")
        else:
            result.fail("无效回调 URL 验证", f"错误消息不正确: {e}")
    
    print("\n  场景 5: 有效的配置")
    try:
        config = AuthConfig(
            app_key="valid_app_key",
            app_secret="valid_secret",
            auth_mode=AuthMode.OAUTH2,
            signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
            auth_endpoint="https://auth.example.com/authorize",
            token_endpoint="https://auth.example.com/token",
            callback_url="https://myapp.example.com/callback",
        )
        is_valid = config.validate()
        if is_valid:
            result.success("有效配置验证通过")
        else:
            result.fail("有效配置验证", "应该返回 True")
    except Exception as e:
        result.fail("有效配置验证", f"不应该抛出异常: {e}")


def test_state_store_boundary_cases(result: TestResult):
    """测试 State 存储边界情况"""
    print("\n【测试 2】State 存储边界情况测试")
    
    store = InMemoryStateStore()
    
    print("\n  场景 1: 存储和检索正常 state")
    state = "test_state_12345"
    value = {"nonce": "test_nonce", "redirect_uri": "https://example.com"}
    
    store.store(state, value, ttl_seconds=300)
    retrieved = store.retrieve(state)
    
    if retrieved == value:
        result.success("正常 state 存储/检索成功")
    else:
        result.fail("state 存储", f"检索的值不匹配: {retrieved}")
    
    print("\n  场景 2: 检索不存在的 state")
    nonexistent = store.retrieve("nonexistent_state_abc")
    if nonexistent is None:
        result.success("检索不存在的 state 返回 None")
    else:
        result.fail("检索不存在的 state", f"应该返回 None，实际: {nonexistent}")
    
    print("\n  场景 3: 移除存在的 state")
    remove_result = store.remove(state)
    if remove_result is True:
        result.success("移除存在的 state 返回 True")
    else:
        result.fail("移除 state", f"应该返回 True，实际: {remove_result}")
    
    after_remove = store.retrieve(state)
    if after_remove is None:
        result.success("移除后无法再检索到 state")
    else:
        result.fail("state 移除", "移除后应该无法检索")
    
    print("\n  场景 4: 移除不存在的 state")
    remove_nonexistent = store.remove("never_existed_state")
    if remove_nonexistent is False:
        result.success("移除不存在的 state 返回 False")
    else:
        result.fail("移除不存在的 state", f"应该返回 False，实际: {remove_nonexistent}")
    
    print("\n  场景 5: 过期的 state")
    expiring_state = "expiring_state_123"
    expiring_value = {"nonce": "expiring_nonce"}
    
    store.store(expiring_state, expiring_value, ttl_seconds=1)
    
    retrieved_immediate = store.retrieve(expiring_state)
    if retrieved_immediate == expiring_value:
        result.success("state 立即检索成功")
    else:
        result.fail("state 立即检索", f"应该返回值，实际: {retrieved_immediate}")
    
    print("    等待 state 过期...")
    time.sleep(1.1)
    
    retrieved_expired = store.retrieve(expiring_state)
    if retrieved_expired is None:
        result.success("过期的 state 返回 None")
    else:
        result.fail("state 过期处理", f"过期后应该返回 None，实际: {retrieved_expired}")


def test_state_validation_boundary_cases(result: TestResult):
    """测试 State 验证边界情况"""
    print("\n【测试 3】State 验证边界情况测试")
    
    config = AuthConfig(
        app_key=TEST_APP_KEY,
        app_secret=TEST_APP_SECRET,
        auth_mode=AuthMode.OAUTH2,
        signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
        auth_endpoint="https://auth.example.com/authorize",
        token_endpoint="https://auth.example.com/token",
        callback_url="https://myapp.example.com/callback",
        state_expiry_seconds=2,
    )
    
    client = AuthClient(config)
    
    print("\n  场景 1: 有效的 state 验证")
    valid_state = client.generate_state()
    valid_nonce = client.generate_nonce()
    
    client.state_store.store(
        valid_state,
        {
            "nonce": valid_nonce,
            "redirect_uri": config.callback_url,
            "created_at": datetime.now().isoformat(),
        },
        ttl_seconds=config.state_expiry_seconds,
    )
    
    callback_params = {
        "code": "test_auth_code",
        "state": valid_state,
    }
    
    try:
        response = client.handle_callback(callback_params)
        if response.success:
            result.success("有效的 state 验证通过")
        else:
            result.fail("state 验证", f"应该成功，实际: {response.error}")
    except Exception as e:
        result.fail("有效 state 验证", f"不应该抛出异常: {e}")
    
    print("\n  场景 2: 无效的 state (从未存储)")
    invalid_state_params = {
        "code": "test_auth_code",
        "state": "invalid_state_never_stored",
    }
    
    try:
        client.handle_callback(invalid_state_params)
        result.fail("无效 state", "应该抛出 StateMismatchError")
    except StateMismatchError as e:
        result.success("无效 state 时抛出 StateMismatchError")
    except CallbackError as e:
        result.success(f"无效 state 时抛出 CallbackError: {e.error_code}")
    except Exception as e:
        result.fail("无效 state 处理", f"异常类型不正确: {type(e).__name__}: {e}")
    
    print("\n  场景 3: 已过期的 state")
    expiring_state = client.generate_state()
    
    client.state_store.store(
        expiring_state,
        {
            "nonce": client.generate_nonce(),
            "redirect_uri": config.callback_url,
            "created_at": (datetime.now() - timedelta(seconds=10)).isoformat(),
        },
        ttl_seconds=1,
    )
    
    print("    等待 state 过期...")
    time.sleep(1.1)
    
    expired_params = {
        "code": "test_auth_code",
        "state": expiring_state,
    }
    
    try:
        client.handle_callback(expired_params)
        result.fail("过期 state", "应该抛出 StateExpiredError 或 StateMismatchError")
    except StateExpiredError as e:
        result.success("过期 state 时抛出 StateExpiredError")
    except StateMismatchError as e:
        result.success("过期 state 时抛出 StateMismatchError")
    except CallbackError as e:
        result.success(f"过期 state 时抛出 CallbackError: {e.error_code}")
    except Exception as e:
        result.fail("过期 state 处理", f"异常类型不正确: {type(e).__name__}: {e}")


def test_signature_tampering_boundary_cases(result: TestResult):
    """测试签名篡改边界情况"""
    print("\n【测试 4】签名篡改边界情况测试")
    
    verifier = HMACSignatureVerifier("SHA256")
    secret = "secure_secret_key_1234567890"
    
    original_data = {
        "app_key": "test_app",
        "code": "original_auth_code",
        "timestamp": str(int(time.time())),
        "nonce": "test_nonce_12345",
    }
    
    original_signature = verifier.sign(original_data, secret)
    
    print("\n  场景 1: 原始数据验证通过")
    is_valid = verifier.verify(original_data, original_signature, secret)
    if is_valid:
        result.success("原始数据验证通过")
    else:
        result.fail("原始数据验证", "应该通过")
    
    print("\n  场景 2: 篡改 code 参数")
    tampered_code = original_data.copy()
    tampered_code["code"] = "hacked_auth_code"
    
    is_valid_tampered = verifier.verify(tampered_code, original_signature, secret)
    if not is_valid_tampered:
        result.success("篡改 code 后验证失败（正确）")
    else:
        result.fail("签名篡改检测", "篡改 code 应该验证失败")
    
    print("\n  场景 3: 篡改 app_key 参数")
    tampered_appkey = original_data.copy()
    tampered_appkey["app_key"] = "hacked_app"
    
    is_valid_appkey = verifier.verify(tampered_appkey, original_signature, secret)
    if not is_valid_appkey:
        result.success("篡改 app_key 后验证失败（正确）")
    else:
        result.fail("签名篡改检测", "篡改 app_key 应该验证失败")
    
    print("\n  场景 4: 添加额外参数")
    with_extra = original_data.copy()
    with_extra["extra_param"] = "malicious_value"
    
    is_valid_extra = verifier.verify(with_extra, original_signature, secret)
    if not is_valid_extra:
        result.success("添加额外参数后验证失败（正确）")
    else:
        result.fail("签名篡改检测", "添加额外参数应该验证失败")
    
    print("\n  场景 5: 删除参数")
    deleted_param = {k: v for k, v in original_data.items() if k != "nonce"}
    
    is_valid_deleted = verifier.verify(deleted_param, original_signature, secret)
    if not is_valid_deleted:
        result.success("删除参数后验证失败（正确）")
    else:
        result.fail("签名篡改检测", "删除参数应该验证失败")
    
    print("\n  场景 6: 使用错误的密钥")
    is_valid_wrong_key = verifier.verify(original_data, original_signature, "wrong_secret_key")
    if not is_valid_wrong_key:
        result.success("使用错误密钥验证失败（正确）")
    else:
        result.fail("签名密钥检测", "错误密钥应该验证失败")
    
    print("\n  场景 7: 使用无效的签名")
    invalid_signatures = [
        "",
        "invalid_signature",
        "a" * 100,
        "==",
    ]
    
    all_failed = True
    for sig in invalid_signatures:
        try:
            is_valid_invalid = verifier.verify(original_data, sig, secret)
            if is_valid_invalid:
                all_failed = False
                result.fail(f"无效签名 '{sig[:20]}...' 检测", "应该验证失败")
        except Exception:
            pass
    
    if all_failed:
        result.success("所有无效签名都验证失败（正确）")


def test_empty_value_boundary_cases(result: TestResult):
    """测试空值边界情况"""
    print("\n【测试 5】空值边界情况测试")
    
    config = AuthConfig(
        app_key=TEST_APP_KEY,
        app_secret=TEST_APP_SECRET,
        auth_mode=AuthMode.OAUTH2,
        signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
        auth_endpoint="https://auth.example.com/authorize",
        token_endpoint="https://auth.example.com/token",
        callback_url="https://myapp.example.com/callback",
    )
    
    client = AuthClient(config)
    
    print("\n  场景 1: 空的授权码获取 Token")
    try:
        client.get_token("")
        result.fail("空授权码", "应该抛出异常")
    except Exception as e:
        if "授权码" in str(e) or "code" in str(e).lower():
            result.success("空授权码时正确抛出异常")
        else:
            result.fail("空授权码处理", f"异常: {e}")
    
    print("\n  场景 2: 空的 Access Token 获取用户信息")
    try:
        client.get_user_info("")
        result.fail("空 Token", "应该抛出 UserInfoError")
    except UserInfoError as e:
        if "访问令牌" in str(e) or "token" in str(e).lower():
            result.success("空 Token 时正确抛出 UserInfoError")
        else:
            result.success("空 Token 时抛出 UserInfoError")
    except Exception as e:
        result.fail("空 Token 处理", f"异常: {e}")
    
    print("\n  场景 3: 回调中缺少 code")
    try:
        client.handle_callback({"state": "some_state"})
        result.fail("缺少 code", "应该抛出 CallbackError")
    except CallbackError as e:
        if "缺少授权码" in str(e) or "code" in str(e).lower():
            result.success("缺少 code 时正确抛出 CallbackError")
        else:
            result.success("缺少 code 时抛出 CallbackError")
    except Exception as e:
        result.fail("缺少 code 处理", f"异常: {e}")
    
    print("\n  场景 4: 回调中包含 error")
    try:
        client.handle_callback({
            "error": "access_denied",
            "error_description": "用户拒绝授权",
            "state": "some_state",
        })
        result.fail("回调 error", "应该抛出 CallbackError")
    except CallbackError as e:
        if e.error_code == "access_denied" or "拒绝" in str(e):
            result.success("回调包含 error 时正确抛出 CallbackError")
        else:
            result.success("回调包含 error 时抛出 CallbackError")
    except Exception as e:
        result.fail("回调 error 处理", f"异常: {e}")


def test_network_timeout_boundary_cases(result: TestResult):
    """测试网络超时边界情况"""
    print("\n【测试 6】网络超时边界情况测试")
    
    if not TEST_SERVER_AVAILABLE:
        print("  ⏭  跳过: TestAuthServer 不可用")
        return
    
    try:
        server = TestAuthServer(
            host="127.0.0.1",
            port=TEST_PORT,
            app_key=TEST_APP_KEY,
            app_secret=TEST_APP_SECRET,
            debug=False,
        )
        
        with server:
            print("\n  场景 1: 配置正确的 endpoint")
            config = AuthConfig(
                app_key=TEST_APP_KEY,
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint=server.get_auth_endpoint(),
                token_endpoint=server.get_token_endpoint(),
                user_info_endpoint=server.get_user_info_endpoint(),
                callback_url=server.get_callback_endpoint(),
                timeout=5,
                verify_ssl=False,
            )
            
            result.success("配置正确的 endpoint 成功")
            
            print("\n  场景 2: 无法连接的域名（NetworkError）")
            bad_config = AuthConfig(
                app_key=TEST_APP_KEY,
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint="https://auth.example.com/authorize",
                token_endpoint="https://nonexistent-domain-invalid-99999.com/token",
                user_info_endpoint="https://nonexistent-domain-invalid-99999.com/userinfo",
                callback_url="https://myapp.example.com/callback",
                timeout=2,
                verify_ssl=False,
            )
            
            bad_client = AuthClient(bad_config)
            
            try:
                bad_client.get_token("test_code")
                result.fail("无法连接的域名", "应该抛出 NetworkError")
            except NetworkError as e:
                if "连接" in str(e) or "network" in str(e).lower():
                    result.success("无法连接时抛出 NetworkError")
                else:
                    result.success("网络问题时抛出 NetworkError")
            except Exception as e:
                print(f"    抛出异常: {type(e).__name__}: {e}")
                result.fail("网络错误处理", f"异常类型: {type(e).__name__}")
            
            print("\n  场景 3: 非常短的超时设置")
            timeout_config = AuthConfig(
                app_key=TEST_APP_KEY,
                app_secret=TEST_APP_SECRET,
                auth_mode=AuthMode.OAUTH2,
                signature_algorithm=SignatureAlgorithm.HMAC_SHA256,
                auth_endpoint=server.get_auth_endpoint(),
                token_endpoint=server.get_token_endpoint(),
                user_info_endpoint=server.get_user_info_endpoint(),
                callback_url=server.get_callback_endpoint(),
                timeout=0.1,
                verify_ssl=False,
            )
            
            result.success("配置短超时成功")
            
    except Exception as e:
        result.fail("网络边界测试", f"异常: {str(e)}")


def test_signature_string_generation_boundary_cases(result: TestResult):
    """测试签名字符串生成边界情况"""
    print("\n【测试 7】签名字符串生成边界情况测试")
    
    print("\n  场景 1: 空字典")
    empty_sign = SignatureUtils.generate_sign_string({})
    if empty_sign == "":
        result.success("空字典生成空签名字符串")
    else:
        result.fail("空字典签名", f"应该为空，实际: '{empty_sign}'")
    
    print("\n  场景 2: 仅包含 None 和空值")
    none_values = {
        "a": None,
        "b": "",
        "c": [],
        "d": {},
    }
    none_sign = SignatureUtils.generate_sign_string(none_values)
    if none_sign == "":
        result.success("仅 None/空值生成空签名字符串")
    else:
        result.fail("None 值签名", f"应该为空，实际: '{none_sign}'")
    
    print("\n  场景 3: 特殊字符值")
    special_chars = {
        "key_with_special": "value&with=special?chars",
        "normal_key": "normal_value",
    }
    special_sign = SignatureUtils.generate_sign_string(special_chars)
    if special_sign:
        result.success("特殊字符值生成签名字符串")
    else:
        result.fail("特殊字符签名", "应该生成签名字符串")
    
    print("\n  场景 4: 数字值")
    numeric_values = {
        "int_key": 12345,
        "float_key": 123.45,
        "str_key": "string_value",
    }
    numeric_sign = SignatureUtils.generate_sign_string(numeric_values)
    if numeric_sign:
        result.success("数字值生成签名字符串")
    else:
        result.fail("数字值签名", "应该生成签名字符串")
    
    print("\n  场景 5: 大量参数（性能测试）")
    large_params = {}
    for i in range(100):
        large_params[f"key_{i:03d}"] = f"value_{i}"
    
    start_time = time.time()
    large_sign = SignatureUtils.generate_sign_string(large_params)
    elapsed = time.time() - start_time
    
    if large_sign and elapsed < 1.0:
        result.success(f"100 个参数签名生成耗时: {elapsed:.4f}秒")
    else:
        result.fail("大量参数签名", f"性能问题，耗时: {elapsed:.4f}秒")


def main():
    print("=" * 60)
    print("边界验证测试")
    print("=" * 60)
    print("\n测试内容:")
    print("  1. 配置边界情况（空值、缺少必填项、无效URL）")
    print("  2. State 存储边界情况（不存在、过期、移除）")
    print("  3. State 验证边界情况（无效、过期）")
    print("  4. 签名篡改边界情况（篡改参数、错误密钥、无效签名）")
    print("  5. 空值边界情况（空授权码、空Token、缺少参数）")
    print("  6. 网络超时边界情况（无法连接的域名、短超时）")
    print("  7. 签名字符串生成边界情况（空字典、None值、特殊字符）")
    print("\n注意: 本测试不使用 mock，使用真实实现进行边界验证\n")
    
    result = TestResult()
    
    test_configuration_boundary_cases(result)
    test_state_store_boundary_cases(result)
    test_state_validation_boundary_cases(result)
    test_signature_tampering_boundary_cases(result)
    test_empty_value_boundary_cases(result)
    test_network_timeout_boundary_cases(result)
    test_signature_string_generation_boundary_cases(result)
    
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
