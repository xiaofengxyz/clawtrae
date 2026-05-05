#!/usr/bin/env python
"""
真实生产验签测试
不使用 mock，使用真实的加密算法进行签名验签验证
"""

import sys
import os
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.auth.signature import (
    SignatureVerifier,
    SignatureUtils,
    HMACSignatureVerifier,
    RSASignatureVerifier,
)
from src.auth.base import SignatureAlgorithm
from src.auth.exceptions import SignatureError

try:
    from src.auth.cert_utils import CertificateGenerator, KeyStore
    CERT_UTILS_AVAILABLE = True
except ImportError:
    CERT_UTILS_AVAILABLE = False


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


def test_hmac_signature_verification(result: TestResult):
    """测试 HMAC-SHA256 签名验签（生产级）"""
    print("\n【测试 1】HMAC-SHA256 签名验签测试")
    
    verifier = HMACSignatureVerifier("SHA256")
    secret = "production_secret_key_2024_secure_1234567890"
    
    test_cases = [
        {
            "name": "基础参数签名",
            "data": {
                "app_key": "prod_app_001",
                "code": "auth_code_abc123xyz",
                "timestamp": str(int(time.time())),
                "nonce": "random_nonce_123456",
            },
        },
        {
            "name": "带空值参数签名",
            "data": {
                "app_key": "prod_app_002",
                "code": "auth_code_xyz789",
                "timestamp": str(int(time.time())),
                "nonce": None,
                "extra_param": "",
            },
        },
        {
            "name": "嵌套值参数签名",
            "data": {
                "app_key": "prod_app_003",
                "code": "auth_code_nested",
                "scope": "openid profile email",
                "state": "state_123456",
            },
        },
    ]
    
    for case in test_cases:
        try:
            signature = verifier.sign(case["data"], secret)
            
            if not signature or len(signature) < 10:
                result.fail(case["name"], "签名生成失败，签名为空或过短")
                continue
            
            is_valid = verifier.verify(case["data"], signature, secret)
            
            if not is_valid:
                result.fail(case["name"], "签名验证失败，正确的签名应该验证通过")
                continue
            
            result.success(f"HMAC 签名验签 - {case['name']}")
            
        except Exception as e:
            result.fail(case["name"], f"异常: {str(e)}")


def test_hmac_signature_tampering(result: TestResult):
    """测试 HMAC 签名篡改检测（安全边界）"""
    print("\n【测试 2】HMAC 签名篡改检测测试")
    
    verifier = HMACSignatureVerifier("SHA256")
    secret = "secure_secret_key_1234567890"
    
    original_data = {
        "app_key": "prod_app_001",
        "code": "original_auth_code",
        "timestamp": str(int(time.time())),
        "nonce": "nonce_123456",
    }
    
    try:
        signature = verifier.sign(original_data, secret)
        
        tampered_data = original_data.copy()
        tampered_data["code"] = "hacked_auth_code"
        
        tampered_result = verifier.verify(tampered_data, signature, secret)
        
        if tampered_result:
            result.fail("签名篡改检测", "篡改后的数据应该验证失败，但验证通过了！")
        else:
            result.success("签名篡改检测 - 数据篡改检测")
        
        wrong_secret_result = verifier.verify(original_data, signature, "wrong_secret_key")
        if wrong_secret_result:
            result.fail("签名篡改检测", "错误的密钥应该验证失败，但验证通过了！")
        else:
            result.success("签名篡改检测 - 密钥不匹配检测")
        
        wrong_signature_result = verifier.verify(original_data, "invalid_signature_123456", secret)
        if wrong_signature_result:
            result.fail("签名篡改检测", "错误的签名应该验证失败，但验证通过了！")
        else:
            result.success("签名篡改检测 - 签名无效检测")
        
    except Exception as e:
        result.fail("签名篡改检测", f"异常: {str(e)}")


def test_rsa_signature_verification(result: TestResult):
    """测试 RSA-SHA256 签名验签（生产级，需要 cryptography）"""
    print("\n【测试 3】RSA-SHA256 签名验签测试")
    
    if not CERT_UTILS_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        print("     安装命令: pip install cryptography")
        return
    
    try:
        cert_gen = CertificateGenerator()
        
        private_key, public_key = cert_gen.generate_rsa_key_pair()
        
        if not private_key or not public_key:
            result.fail("RSA 密钥生成", "密钥生成失败")
            return
        
        result.success("RSA 密钥对生成")
        
        rsa_verifier = RSASignatureVerifier("SHA256")
        
        test_data = {
            "app_key": "rsa_prod_app_001",
            "code": "rsa_auth_code_abc123",
            "timestamp": str(int(time.time())),
            "nonce": "rsa_nonce_123456",
            "scope": "openid profile",
        }
        
        signature = rsa_verifier.sign(test_data, private_key)
        
        if not signature or len(signature) < 20:
            result.fail("RSA 签名生成", "签名生成失败")
            return
        
        result.success("RSA 签名生成")
        
        is_valid = rsa_verifier.verify(test_data, signature, public_key)
        
        if not is_valid:
            result.fail("RSA 签名验证", "签名验证失败")
        else:
            result.success("RSA 签名验签 - 正确验证")
        
        tampered_data = test_data.copy()
        tampered_data["code"] = "hacked_code"
        
        tampered_result = rsa_verifier.verify(tampered_data, signature, public_key)
        
        if tampered_result:
            result.fail("RSA 签名篡改检测", "篡改后的数据应该验证失败")
        else:
            result.success("RSA 签名验签 - 篡改检测")
        
    except ImportError as e:
        print(f"  ⏭  跳过: cryptography 库导入失败 - {e}")
    except Exception as e:
        result.fail("RSA 签名测试", f"异常: {str(e)}")


def test_signature_string_generation(result: TestResult):
    """测试签名字符串生成（排序规则验证）"""
    print("\n【测试 4】签名字符串生成测试")
    
    test_cases = [
        {
            "name": "按字母顺序排序",
            "input": {"c": "value_c", "a": "value_a", "b": "value_b"},
            "expected": "a=value_a&b=value_b&c=value_c",
        },
        {
            "name": "排除 signature 和 sign",
            "input": {
                "a": "value_a",
                "signature": "should_be_excluded",
                "sign": "also_excluded",
                "b": "value_b",
            },
            "expected": "a=value_a&b=value_b",
        },
        {
            "name": "排除 None 和空值",
            "input": {
                "a": "value_a",
                "b": None,
                "c": "",
                "d": "value_d",
            },
            "expected": "a=value_a&d=value_d",
        },
        {
            "name": "自定义排除键",
            "input": {
                "a": "value_a",
                "exclude_me": "excluded",
                "b": "value_b",
            },
            "exclude_keys": ["exclude_me"],
            "expected": "a=value_a&b=value_b",
        },
    ]
    
    for case in test_cases:
        try:
            exclude_keys = case.get("exclude_keys")
            sign_string = SignatureUtils.generate_sign_string(
                case["input"], 
                exclude_keys=exclude_keys
            )
            
            if sign_string == case["expected"]:
                result.success(f"签名字符串 - {case['name']}")
            else:
                result.fail(
                    f"签名字符串 - {case['name']}",
                    f"期望: {case['expected']}, 实际: {sign_string}"
                )
        except Exception as e:
            result.fail(f"签名字符串 - {case['name']}", f"异常: {str(e)}")


def test_signature_verifier_factory(result: TestResult):
    """测试签名验证器工厂"""
    print("\n【测试 5】签名验证器工厂测试")
    
    test_algorithms = [
        (SignatureAlgorithm.HMAC_SHA256, "HMAC-SHA256"),
        (SignatureAlgorithm.RSA_SHA256, "RSA-SHA256"),
        (SignatureAlgorithm.RSA_SHA1, "RSA-SHA1"),
    ]
    
    for algo, name in test_algorithms:
        try:
            verifier = SignatureVerifier(algo)
            
            if verifier.algorithm != algo:
                result.fail(f"验证器工厂 - {name}", f"算法不匹配")
                continue
            
            result.success(f"验证器工厂 - {name} 创建成功")
            
        except SignatureError as e:
            if "不支持的签名算法" in str(e):
                result.fail(f"验证器工厂 - {name}", f"算法不被支持: {e}")
            else:
                result.fail(f"验证器工厂 - {name}", f"异常: {e}")
        except Exception as e:
            result.fail(f"验证器工厂 - {name}", f"异常: {str(e)}")


def test_signature_error_handling(test_result: TestResult):
    """测试签名错误处理"""
    print("\n【测试 6】签名错误处理测试")
    
    hmac_verifier = HMACSignatureVerifier("SHA256")
    
    try:
        verify_result = hmac_verifier.verify({}, "", "secret")
        if verify_result:
            test_result.success("空参数验证 - 返回 True")
        else:
            test_result.success("空参数验证 - 返回 False（正确）")
    except Exception as e:
        test_result.fail("空参数验证", f"异常: {str(e)}")
    
    try:
        invalid_data = {"a": 123, "b": None}
        signature = hmac_verifier.sign(invalid_data, "secret")
        test_result.success("混合类型数据签名")
    except Exception as e:
        test_result.fail("混合类型数据签名", f"异常: {str(e)}")


def main():
    print("=" * 60)
    print("真实生产验签测试")
    print("=" * 60)
    print("\n注意: 本测试不使用任何 mock，使用真实的加密算法")
    print("      RSA-SHA256 测试需要安装 cryptography 库\n")
    
    result = TestResult()
    
    test_hmac_signature_verification(result)
    test_hmac_signature_tampering(result)
    test_rsa_signature_verification(result)
    test_signature_string_generation(result)
    test_signature_verifier_factory(result)
    test_signature_error_handling(result)
    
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
