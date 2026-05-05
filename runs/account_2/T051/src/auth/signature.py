import hashlib
import hmac
import base64
import re
from typing import Dict, Any, List, Optional, Tuple
from abc import ABC, abstractmethod

from .base import BaseSignatureVerifier, SignatureAlgorithm
from .exceptions import SignatureError


class SignatureUtils:
    @staticmethod
    def generate_sign_string(params: Dict[str, Any], exclude_keys: Optional[List[str]] = None) -> str:
        if exclude_keys is None:
            exclude_keys = ["signature", "sign"]
        
        def is_empty_value(value: Any) -> bool:
            if value is None:
                return True
            if value == "":
                return True
            if isinstance(value, (list, dict)) and len(value) == 0:
                return True
            return False
        
        sorted_keys = sorted([k for k in params.keys() if k not in exclude_keys])
        sign_parts = []
        for key in sorted_keys:
            value = params[key]
            if not is_empty_value(value):
                sign_parts.append(f"{key}={value}")
        
        return "&".join(sign_parts)
    
    @staticmethod
    def format_rsa_key(key: str, is_public: bool = True) -> str:
        key = key.strip()
        header = "-----BEGIN PUBLIC KEY-----" if is_public else "-----BEGIN PRIVATE KEY-----"
        footer = "-----END PUBLIC KEY-----" if is_public else "-----END PRIVATE KEY-----"
        
        if key.startswith(header):
            return key
        
        key = re.sub(r"-----.*?-----", "", key)
        key = re.sub(r"\s+", "", key)
        
        lines = [key[i:i + 64] for i in range(0, len(key), 64)]
        formatted_key = f"{header}\n" + "\n".join(lines) + f"\n{footer}"
        
        return formatted_key


class RSASignatureVerifier(BaseSignatureVerifier):
    def __init__(self, algorithm: str = "SHA256"):
        self.algorithm = algorithm
    
    def verify(self, data: Dict[str, Any], signature: str, public_key: str) -> bool:
        try:
            from cryptography.hazmat.primitives import hashes, serialization
            from cryptography.hazmat.primitives.asymmetric import padding
            from cryptography.exceptions import InvalidSignature
            
            sign_string = SignatureUtils.generate_sign_string(data)
            formatted_key = SignatureUtils.format_rsa_key(public_key, is_public=True)
            
            public_key_obj = serialization.load_pem_public_key(formatted_key.encode("utf-8"))
            
            hash_algorithm = self._get_hash_algorithm()
            
            try:
                public_key_obj.verify(
                    base64.b64decode(signature),
                    sign_string.encode("utf-8"),
                    padding.PKCS1v15(),
                    hash_algorithm,
                )
                return True
            except InvalidSignature:
                return False
        except ImportError:
            return self._verify_without_cryptography(data, signature, public_key)
        except Exception as e:
            raise SignatureError(f"RSA签名验证失败: {str(e)}")
    
    def _verify_without_cryptography(self, data: Dict[str, Any], signature: str, public_key: str) -> bool:
        raise SignatureError(
            "RSA签名验证需要安装 cryptography 库: pip install cryptography"
        )
    
    def sign(self, data: Dict[str, Any], private_key: str) -> str:
        try:
            from cryptography.hazmat.primitives import hashes, serialization
            from cryptography.hazmat.primitives.asymmetric import padding
            
            sign_string = SignatureUtils.generate_sign_string(data)
            formatted_key = SignatureUtils.format_rsa_key(private_key, is_public=False)
            
            private_key_obj = serialization.load_pem_private_key(
                formatted_key.encode("utf-8"),
                password=None,
            )
            
            hash_algorithm = self._get_hash_algorithm()
            
            signature = private_key_obj.sign(
                sign_string.encode("utf-8"),
                padding.PKCS1v15(),
                hash_algorithm,
            )
            
            return base64.b64encode(signature).decode("utf-8")
        except ImportError:
            raise SignatureError(
                "RSA签名需要安装 cryptography 库: pip install cryptography"
            )
        except Exception as e:
            raise SignatureError(f"RSA签名失败: {str(e)}")
    
    def _get_hash_algorithm(self):
        from cryptography.hazmat.primitives import hashes
        
        algorithm_map = {
            "SHA1": hashes.SHA1(),
            "SHA256": hashes.SHA256(),
            "SHA512": hashes.SHA512(),
        }
        
        return algorithm_map.get(self.algorithm.upper(), hashes.SHA256())


class SM2SignatureVerifier(BaseSignatureVerifier):
    def verify(self, data: Dict[str, Any], signature: str, public_key: str) -> bool:
        try:
            from gmssl import sm2, func
            
            sign_string = SignatureUtils.generate_sign_string(data)
            
            sm2_crypt = sm2.CryptSM2(
                public_key=public_key,
                private_key="",
            )
            
            return sm2_crypt.verify(signature, sign_string.encode("utf-8"))
        except ImportError:
            raise SignatureError(
                "SM2签名验证需要安装 gmssl 库: pip install gmssl"
            )
        except Exception as e:
            raise SignatureError(f"SM2签名验证失败: {str(e)}")
    
    def sign(self, data: Dict[str, Any], private_key: str) -> str:
        try:
            from gmssl import sm2, func
            
            sign_string = SignatureUtils.generate_sign_string(data)
            
            sm2_crypt = sm2.CryptSM2(
                public_key="",
                private_key=private_key,
            )
            
            return sm2_crypt.sign_with_sm3(sign_string.encode("utf-8"))
        except ImportError:
            raise SignatureError(
                "SM2签名需要安装 gmssl 库: pip install gmssl"
            )
        except Exception as e:
            raise SignatureError(f"SM2签名失败: {str(e)}")


class HMACSignatureVerifier(BaseSignatureVerifier):
    def __init__(self, algorithm: str = "SHA256"):
        self.algorithm = algorithm
    
    def verify(self, data: Dict[str, Any], signature: str, secret: str) -> bool:
        try:
            sign_string = SignatureUtils.generate_sign_string(data)
            
            hash_algorithm = self._get_hash_algorithm()
            expected_signature = hmac.new(
                secret.encode("utf-8"),
                sign_string.encode("utf-8"),
                hash_algorithm,
            ).digest()
            
            expected_b64 = base64.b64encode(expected_signature).decode("utf-8")
            
            return hmac.compare_digest(expected_b64, signature)
        except Exception as e:
            raise SignatureError(f"HMAC签名验证失败: {str(e)}")
    
    def sign(self, data: Dict[str, Any], secret: str) -> str:
        try:
            sign_string = SignatureUtils.generate_sign_string(data)
            
            hash_algorithm = self._get_hash_algorithm()
            signature = hmac.new(
                secret.encode("utf-8"),
                sign_string.encode("utf-8"),
                hash_algorithm,
            ).digest()
            
            return base64.b64encode(signature).decode("utf-8")
        except Exception as e:
            raise SignatureError(f"HMAC签名失败: {str(e)}")
    
    def _get_hash_algorithm(self):
        algorithm_map = {
            "SHA1": hashlib.sha1,
            "SHA256": hashlib.sha256,
            "SHA512": hashlib.sha512,
        }
        
        return algorithm_map.get(self.algorithm.upper(), hashlib.sha256)


class SignatureVerifierFactory:
    _verifiers = {
        SignatureAlgorithm.RSA_SHA256: lambda: RSASignatureVerifier("SHA256"),
        SignatureAlgorithm.RSA_SHA1: lambda: RSASignatureVerifier("SHA1"),
        SignatureAlgorithm.SM2: lambda: SM2SignatureVerifier(),
        SignatureAlgorithm.HMAC_SHA256: lambda: HMACSignatureVerifier("SHA256"),
    }
    
    @classmethod
    def get_verifier(cls, algorithm: SignatureAlgorithm) -> BaseSignatureVerifier:
        if algorithm not in cls._verifiers:
            raise SignatureError(f"不支持的签名算法: {algorithm.value}")
        
        return cls._verifiers[algorithm]()


class SignatureVerifier:
    def __init__(self, algorithm: SignatureAlgorithm = SignatureAlgorithm.RSA_SHA256):
        self.algorithm = algorithm
        self._verifier = SignatureVerifierFactory.get_verifier(algorithm)
    
    def verify(self, data: Dict[str, Any], signature: str, key: str) -> bool:
        return self._verifier.verify(data, signature, key)
    
    def sign(self, data: Dict[str, Any], key: str) -> str:
        return self._verifier.sign(data, key)
    
    @staticmethod
    def generate_sign_string(params: Dict[str, Any], exclude_keys: Optional[List[str]] = None) -> str:
        return SignatureUtils.generate_sign_string(params, exclude_keys)
