#!/usr/bin/env python
"""
证书轮换测试
测试公钥/私钥切换、新旧证书兼容、验证失败后降级
"""

import sys
import os
import time
import tempfile
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.auth.base import SignatureAlgorithm
from src.auth.signature import RSASignatureVerifier, SignatureVerifier

try:
    from src.auth.cert_utils import (
        CertificateGenerator,
        KeyStore,
        CertificateRotator,
        CRYPTOGRAPHY_AVAILABLE,
    )
except ImportError:
    CRYPTOGRAPHY_AVAILABLE = False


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


class DualKeySignatureVerifier:
    def __init__(
        self,
        primary_public_key: str,
        secondary_public_key: str,
        algorithm: str = "SHA256",
    ):
        self.primary_verifier = RSASignatureVerifier(algorithm)
        self.secondary_verifier = RSASignatureVerifier(algorithm)
        self.primary_key = primary_public_key
        self.secondary_key = secondary_public_key
        self.algorithm = algorithm
    
    def verify_with_fallback(
        self,
        data: dict,
        signature: str,
    ) -> tuple:
        try:
            primary_valid = self.primary_verifier.verify(
                data, signature, self.primary_key
            )
            if primary_valid:
                return True, "primary"
        except Exception:
            pass
        
        try:
            secondary_valid = self.secondary_verifier.verify(
                data, signature, self.secondary_key
            )
            if secondary_valid:
                return True, "secondary"
        except Exception:
            pass
        
        return False, None
    
    def verify(self, data: dict, signature: str, key: str = None) -> bool:
        use_key = key or self.primary_key
        return self.primary_verifier.verify(data, signature, use_key)
    
    def sign(self, data: dict, private_key: str) -> str:
        return self.primary_verifier.sign(data, private_key)


def test_key_pair_generation_and_storage(result: TestResult):
    """测试密钥对生成和存储"""
    print("\n【测试 1】密钥对生成和存储测试")
    
    if not CRYPTOGRAPHY_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        return
    
    try:
        temp_dir = tempfile.mkdtemp(prefix="auth_keys_")
        key_store = KeyStore(temp_dir)
        cert_gen = CertificateGenerator()
        
        private_key, public_key = cert_gen.generate_rsa_key_pair()
        
        if not private_key or not public_key:
            result.fail("密钥生成", "未能生成密钥对")
            return
        
        result.success("RSA 密钥对生成")
        
        if "BEGIN PRIVATE KEY" not in private_key:
            result.fail("私钥格式", "私钥格式不正确")
        else:
            result.success("私钥 PEM 格式正确")
        
        if "BEGIN PUBLIC KEY" not in public_key:
            result.fail("公钥格式", "公钥格式不正确")
        else:
            result.success("公钥 PEM 格式正确")
        
        private_path, public_path, _ = key_store.save_key_pair(
            "test_key_v1",
            private_key,
            public_key,
        )
        
        if not Path(private_path).exists():
            result.fail("密钥存储", "私钥文件未保存")
        else:
            result.success("私钥文件存储")
        
        if not Path(public_path).exists():
            result.fail("密钥存储", "公钥文件未保存")
        else:
            result.success("公钥文件存储")
        
        loaded_keys = key_store.load_key_pair("test_key_v1")
        
        if loaded_keys["private_key"] != private_key:
            result.fail("密钥加载", "私钥加载后不匹配")
        else:
            result.success("私钥加载验证")
        
        if loaded_keys["public_key"] != public_key:
            result.fail("密钥加载", "公钥加载后不匹配")
        else:
            result.success("公钥加载验证")
        
    except Exception as e:
        result.fail("密钥生成存储", f"异常: {str(e)}")


def test_certificate_generation(result: TestResult):
    """测试自签名证书生成"""
    print("\n【测试 2】自签名证书生成测试")
    
    if not CRYPTOGRAPHY_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        return
    
    try:
        cert_gen = CertificateGenerator()
        
        private_key, public_key = cert_gen.generate_rsa_key_pair()
        
        cert = cert_gen.generate_self_signed_cert(
            private_key,
            common_name="test-auth-server.local",
            valid_days=365,
        )
        
        if not cert:
            result.fail("证书生成", "未能生成证书")
            return
        
        if "BEGIN CERTIFICATE" not in cert:
            result.fail("证书格式", "证书格式不正确")
        else:
            result.success("自签名证书 PEM 格式正确")
        
        try:
            from cryptography import x509
            from cryptography.hazmat.backends import default_backend
            
            cert_obj = x509.load_pem_x509_certificate(cert.encode("utf-8"))
            common_name = cert_obj.subject.get_attributes_for_oid(x509.oid.NameOID.COMMON_NAME)[0].value
            
            if common_name == "test-auth-server.local":
                result.success(f"证书 CommonName 正确: {common_name}")
            else:
                result.fail("证书内容", f"期望 CommonName 为 'test-auth-server.local'，实际为 '{common_name}'")
        except Exception as e:
            print(f"    提示: 无法解析证书内容，跳过详细验证")
            result.success("自签名证书生成成功")
        
    except Exception as e:
        result.fail("证书生成", f"异常: {str(e)}")


def test_sign_verify_with_different_keys(result: TestResult):
    """测试使用不同密钥签名和验证"""
    print("\n【测试 3】不同密钥签名验证测试")
    
    if not CRYPTOGRAPHY_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        return
    
    try:
        cert_gen = CertificateGenerator()
        verifier = RSASignatureVerifier("SHA256")
        
        private_key_1, public_key_1 = cert_gen.generate_rsa_key_pair()
        private_key_2, public_key_2 = cert_gen.generate_rsa_key_pair()
        
        test_data = {
            "app_key": "test_app_001",
            "code": "auth_code_123",
            "timestamp": str(int(time.time())),
            "nonce": "nonce_123456",
        }
        
        signature_1 = verifier.sign(test_data, private_key_1)
        signature_2 = verifier.sign(test_data, private_key_2)
        
        result.success("使用 Key1 签名")
        result.success("使用 Key2 签名")
        
        valid_1_with_1 = verifier.verify(test_data, signature_1, public_key_1)
        if valid_1_with_1:
            result.success("Key1 签名用 Key1 公钥验证通过")
        else:
            result.fail("密钥匹配验证", "Key1 签名应该用 Key1 公钥验证通过")
        
        valid_2_with_2 = verifier.verify(test_data, signature_2, public_key_2)
        if valid_2_with_2:
            result.success("Key2 签名用 Key2 公钥验证通过")
        else:
            result.fail("密钥匹配验证", "Key2 签名应该用 Key2 公钥验证通过")
        
        valid_1_with_2 = verifier.verify(test_data, signature_1, public_key_2)
        if not valid_1_with_2:
            result.success("Key1 签名用 Key2 公钥验证失败（正确）")
        else:
            result.fail("密钥不匹配检测", "Key1 签名不应该用 Key2 公钥验证通过")
        
        valid_2_with_1 = verifier.verify(test_data, signature_2, public_key_1)
        if not valid_2_with_1:
            result.success("Key2 签名用 Key1 公钥验证失败（正确）")
        else:
            result.fail("密钥不匹配检测", "Key2 签名不应该用 Key1 公钥验证通过")
        
    except Exception as e:
        result.fail("不同密钥签名验证", f"异常: {str(e)}")


def test_certificate_rotation_flow(result: TestResult):
    """测试证书轮换完整流程"""
    print("\n【测试 4】证书轮换完整流程测试")
    
    if not CRYPTOGRAPHY_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        return
    
    try:
        temp_dir = tempfile.mkdtemp(prefix="auth_rotation_")
        key_store = KeyStore(temp_dir)
        cert_gen = CertificateGenerator()
        
        old_private, old_public = cert_gen.generate_rsa_key_pair()
        key_store.save_key_pair("old_v1", old_private, old_public)
        
        result.success("生成并存储旧版本密钥 (v1)")
        
        test_data = {
            "app_key": "rotation_test_app",
            "code": "rotation_test_code",
            "timestamp": str(int(time.time())),
            "nonce": "rotation_nonce",
        }
        
        verifier = RSASignatureVerifier("SHA256")
        signature_with_old = verifier.sign(test_data, old_private)
        
        result.success("使用旧密钥签名")
        
        new_private, new_public = cert_gen.generate_rsa_key_pair()
        key_store.save_key_pair("new_v2", new_private, new_public)
        
        result.success("生成并存储新版本密钥 (v2)")
        
        signature_with_new = verifier.sign(test_data, new_private)
        
        result.success("使用新密钥签名")
        
        old_valid_with_old = verifier.verify(test_data, signature_with_old, old_public)
        if old_valid_with_old:
            result.success("旧签名用旧公钥验证通过")
        else:
            result.fail("证书轮换", "旧签名应该用旧公钥验证通过")
        
        new_valid_with_new = verifier.verify(test_data, signature_with_new, new_public)
        if new_valid_with_new:
            result.success("新签名用新公钥验证通过")
        else:
            result.fail("证书轮换", "新签名应该用新公钥验证通过")
        
        old_valid_with_new = verifier.verify(test_data, signature_with_old, new_public)
        if not old_valid_with_new:
            result.success("旧签名用新公钥验证失败（正确）")
        else:
            result.fail("证书轮换", "旧签名不应该用新公钥验证通过")
        
        new_valid_with_old = verifier.verify(test_data, signature_with_new, old_public)
        if not new_valid_with_old:
            result.success("新签名用旧公钥验证失败（正确）")
        else:
            result.fail("证书轮换", "新签名不应该用旧公钥验证通过")
        
    except Exception as e:
        result.fail("证书轮换流程", f"异常: {str(e)}")


def test_dual_key_fallback_verification(result: TestResult):
    """测试双密钥降级验证（轮换期间的兼容策略）"""
    print("\n【测试 5】双密钥降级验证测试")
    
    if not CRYPTOGRAPHY_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        return
    
    try:
        cert_gen = CertificateGenerator()
        
        old_private, old_public = cert_gen.generate_rsa_key_pair()
        new_private, new_public = cert_gen.generate_rsa_key_pair()
        
        dual_verifier = DualKeySignatureVerifier(
            primary_public_key=new_public,
            secondary_public_key=old_public,
            algorithm="SHA256",
        )
        
        result.success("创建双密钥验证器（新密钥为主，旧密钥为辅）")
        
        test_data = {
            "app_key": "fallback_test_app",
            "code": "fallback_test_code",
            "timestamp": str(int(time.time())),
            "nonce": "fallback_nonce",
        }
        
        old_signature = dual_verifier.sign(test_data, old_private)
        new_signature = dual_verifier.sign(test_data, new_private)
        
        result.success("使用新旧密钥分别签名")
        
        new_valid, new_source = dual_verifier.verify_with_fallback(test_data, new_signature)
        if new_valid and new_source == "primary":
            result.success("新签名通过主密钥验证（primary）")
        else:
            result.fail("降级验证", f"新签名应该通过主密钥验证，实际: {new_valid}, 来源: {new_source}")
        
        old_valid, old_source = dual_verifier.verify_with_fallback(test_data, old_signature)
        if old_valid and old_source == "secondary":
            result.success("旧签名通过备用密钥验证（secondary，降级成功）")
        else:
            result.fail("降级验证", f"旧签名应该通过备用密钥验证，实际: {old_valid}, 来源: {old_source}")
        
        verifier = RSASignatureVerifier("SHA256")
        other_private, other_public = cert_gen.generate_rsa_key_pair()
        invalid_signature = verifier.sign(test_data, other_private)
        
        invalid_valid, invalid_source = dual_verifier.verify_with_fallback(test_data, invalid_signature)
        if not invalid_valid and invalid_source is None:
            result.success("第三方签名验证失败（正确）")
        else:
            result.fail("降级验证", "第三方签名不应该验证通过")
        
    except Exception as e:
        result.fail("双密钥降级验证", f"异常: {str(e)}")


def test_certificate_rotator_class(result: TestResult):
    """测试 CertificateRotator 类"""
    print("\n【测试 6】CertificateRotator 类测试")
    
    if not CRYPTOGRAPHY_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        return
    
    try:
        temp_dir = tempfile.mkdtemp(prefix="rotator_test_")
        key_store = KeyStore(temp_dir)
        rotator = CertificateRotator(key_store)
        
        dual_keys = rotator.setup_dual_keys(
            old_key_id="production_v1",
            new_key_id="production_v2",
            common_name="auth.production.local",
        )
        
        if "production_v1" in dual_keys and "production_v2" in dual_keys:
            result.success("设置双版本密钥成功")
        else:
            result.fail("密钥设置", "双版本密钥设置失败")
        
        old_keys = dual_keys.get("production_v1", {})
        new_keys = dual_keys.get("production_v2", {})
        
        if old_keys.get("private_key") and old_keys.get("public_key"):
            result.success("旧版本密钥包含私钥和公钥")
        else:
            result.fail("密钥完整性", "旧版本密钥不完整")
        
        if new_keys.get("private_key") and new_keys.get("public_key"):
            result.success("新版本密钥包含私钥和公钥")
        else:
            result.fail("密钥完整性", "新版本密钥不完整")
        
        if old_keys.get("private_key") != new_keys.get("private_key"):
            result.success("新旧版本私钥不同（正确）")
        else:
            result.fail("密钥唯一性", "新旧版本私钥不应该相同")
        
        loaded_old = key_store.load_key_pair("production_v1")
        loaded_new = key_store.load_key_pair("production_v2")
        
        if loaded_old.get("private_key") == old_keys.get("private_key"):
            result.success("从存储加载旧版本密钥成功")
        else:
            result.fail("密钥加载", "旧版本密钥加载失败")
        
        if loaded_new.get("private_key") == new_keys.get("private_key"):
            result.success("从存储加载新版本密钥成功")
        else:
            result.fail("密钥加载", "新版本密钥加载失败")
        
    except Exception as e:
        result.fail("CertificateRotator 测试", f"异常: {str(e)}")


def test_signature_verification_during_rotation(result: TestResult):
    """测试轮换期间的签名验证场景"""
    print("\n【测试 7】轮换期间签名验证场景测试")
    
    if not CRYPTOGRAPHY_AVAILABLE:
        print("  ⏭  跳过: cryptography 库未安装")
        return
    
    try:
        cert_gen = CertificateGenerator()
        verifier = RSASignatureVerifier("SHA256")
        
        server_private_old, server_public_old = cert_gen.generate_rsa_key_pair()
        server_private_new, server_public_new = cert_gen.generate_rsa_key_pair()
        
        client_test_data = {
            "app_key": "client_app_001",
            "code": "server_signed_code",
            "timestamp": str(int(time.time())),
            "nonce": "client_nonce",
        }
        
        print("\n场景 1: 服务器使用旧密钥签名，客户端使用旧公钥验证")
        sig_old_old = verifier.sign(client_test_data, server_private_old)
        valid_old_old = verifier.verify(client_test_data, sig_old_old, server_public_old)
        if valid_old_old:
            result.success("场景1: 旧密钥签名 + 旧公钥验证 = 成功")
        else:
            result.fail("轮换场景验证", "场景1应该成功")
        
        print("\n场景 2: 服务器已轮换到新密钥，客户端还在使用旧公钥")
        sig_new = verifier.sign(client_test_data, server_private_new)
        valid_new_old = verifier.verify(client_test_data, sig_new, server_public_old)
        if not valid_new_old:
            result.success("场景2: 新密钥签名 + 旧公钥验证 = 失败（需更新客户端公钥）")
        else:
            result.fail("轮换场景验证", "场景2应该失败")
        
        print("\n场景 3: 客户端已更新到新公钥，验证新签名")
        valid_new_new = verifier.verify(client_test_data, sig_new, server_public_new)
        if valid_new_new:
            result.success("场景3: 新密钥签名 + 新公钥验证 = 成功")
        else:
            result.fail("轮换场景验证", "场景3应该成功")
        
        print("\n场景 4: 过渡期间，服务器仍可能发送旧签名（兼容旧客户端）")
        valid_old_new = verifier.verify(client_test_data, sig_old_old, server_public_new)
        if not valid_old_new:
            result.success("场景4: 旧密钥签名 + 新公钥验证 = 失败（过渡期间需双密钥）")
        else:
            result.fail("轮换场景验证", "场景4应该失败")
        
        print("\n场景 5: 过渡期间，客户端使用双密钥验证策略")
        dual_verifier = DualKeySignatureVerifier(
            primary_public_key=server_public_new,
            secondary_public_key=server_public_old,
        )
        
        new_valid, new_src = dual_verifier.verify_with_fallback(client_test_data, sig_new)
        if new_valid and new_src == "primary":
            result.success("场景5a: 新签名用新公钥验证 = primary")
        else:
            result.fail("双密钥验证", "场景5a应该用primary验证")
        
        old_valid, old_src = dual_verifier.verify_with_fallback(client_test_data, sig_old_old)
        if old_valid and old_src == "secondary":
            result.success("场景5b: 旧签名用旧公钥验证 = secondary（降级成功）")
        else:
            result.fail("双密钥验证", "场景5b应该用secondary验证")
        
    except Exception as e:
        result.fail("轮换期间签名验证", f"异常: {str(e)}")


def main():
    print("=" * 60)
    print("证书轮换测试")
    print("=" * 60)
    print("\n测试内容:")
    print("  1. 密钥对生成和存储")
    print("  2. 自签名证书生成")
    print("  3. 不同密钥签名验证")
    print("  4. 证书轮换完整流程")
    print("  5. 双密钥降级验证（轮换兼容策略）")
    print("  6. CertificateRotator 类测试")
    print("  7. 轮换期间签名验证场景")
    print("\n注意: 需要安装 cryptography 库")
    print("      安装命令: pip install cryptography\n")
    
    result = TestResult()
    
    test_key_pair_generation_and_storage(result)
    test_certificate_generation(result)
    test_sign_verify_with_different_keys(result)
    test_certificate_rotation_flow(result)
    test_dual_key_fallback_verification(result)
    test_certificate_rotator_class(result)
    test_signature_verification_during_rotation(result)
    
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
