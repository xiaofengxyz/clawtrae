import os
import tempfile
from pathlib import Path
from typing import Tuple, Dict, Any, Optional

try:
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa, padding
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from datetime import datetime, timedelta
    CRYPTOGRAPHY_AVAILABLE = True
except ImportError:
    CRYPTOGRAPHY_AVAILABLE = False


class CertificateGenerator:
    def __init__(self, key_size: int = 2048):
        if not CRYPTOGRAPHY_AVAILABLE:
            raise ImportError(
                "cryptography 库未安装，请运行: pip install cryptography"
            )
        self.key_size = key_size
    
    def generate_rsa_key_pair(self) -> Tuple[str, str]:
        private_key = rsa.generate_private_key(
            public_exponent=65537,
            key_size=self.key_size,
        )
        
        private_pem = private_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        )
        
        public_key = private_key.public_key()
        public_pem = public_key.public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        
        return private_pem.decode("utf-8"), public_pem.decode("utf-8")
    
    def generate_self_signed_cert(
        self,
        private_key_pem: str,
        common_name: str = "test-auth-server.local",
        valid_days: int = 365,
    ) -> str:
        private_key = serialization.load_pem_private_key(
            private_key_pem.encode("utf-8"),
            password=None,
        )
        
        subject = issuer = x509.Name([
            x509.NameAttribute(NameOID.COUNTRY_NAME, "CN"),
            x509.NameAttribute(NameOID.STATE_OR_PROVINCE_NAME, "Beijing"),
            x509.NameAttribute(NameOID.LOCALITY_NAME, "Beijing"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Test Organization"),
            x509.NameAttribute(NameOID.COMMON_NAME, common_name),
        ])
        
        cert = x509.CertificateBuilder().subject_name(
            subject
        ).issuer_name(
            issuer
        ).public_key(
            private_key.public_key()
        ).serial_number(
            x509.random_serial_number()
        ).not_valid_before(
            datetime.utcnow()
        ).not_valid_after(
            datetime.utcnow() + timedelta(days=valid_days)
        ).add_extension(
            x509.SubjectAlternativeName([
                x509.DNSName("localhost"),
                x509.DNSName(common_name),
            ]),
            critical=False,
        ).sign(private_key, hashes.SHA256())
        
        cert_pem = cert.public_bytes(serialization.Encoding.PEM)
        return cert_pem.decode("utf-8")


class KeyStore:
    def __init__(self, storage_dir: Optional[str] = None):
        if storage_dir:
            self.storage_dir = Path(storage_dir)
            self.storage_dir.mkdir(parents=True, exist_ok=True)
        else:
            self.storage_dir = Path(tempfile.gettempdir()) / "auth_test_keys"
            self.storage_dir.mkdir(parents=True, exist_ok=True)
        
        self.keys: Dict[str, Dict[str, Any]] = {}
    
    def save_key_pair(
        self,
        key_id: str,
        private_key: str,
        public_key: str,
        certificate: Optional[str] = None,
    ) -> Tuple[Path, Path, Optional[Path]]:
        private_path = self.storage_dir / f"{key_id}_private.pem"
        public_path = self.storage_dir / f"{key_id}_public.pem"
        cert_path = None
        
        with open(private_path, "w", encoding="utf-8") as f:
            f.write(private_key)
        
        with open(public_path, "w", encoding="utf-8") as f:
            f.write(public_key)
        
        if certificate:
            cert_path = self.storage_dir / f"{key_id}_cert.pem"
            with open(cert_path, "w", encoding="utf-8") as f:
                f.write(certificate)
        
        self.keys[key_id] = {
            "private_key": private_key,
            "public_key": public_key,
            "certificate": certificate,
            "private_path": private_path,
            "public_path": public_path,
            "cert_path": cert_path,
        }
        
        return private_path, public_path, cert_path
    
    def load_key_pair(self, key_id: str) -> Dict[str, Any]:
        if key_id in self.keys:
            return self.keys[key_id]
        
        private_path = self.storage_dir / f"{key_id}_private.pem"
        public_path = self.storage_dir / f"{key_id}_public.pem"
        cert_path = self.storage_dir / f"{key_id}_cert.pem"
        
        if not private_path.exists() or not public_path.exists():
            raise FileNotFoundError(f"Key pair not found: {key_id}")
        
        with open(private_path, "r", encoding="utf-8") as f:
            private_key = f.read()
        
        with open(public_path, "r", encoding="utf-8") as f:
            public_key = f.read()
        
        certificate = None
        if cert_path.exists():
            with open(cert_path, "r", encoding="utf-8") as f:
                certificate = f.read()
        
        self.keys[key_id] = {
            "private_key": private_key,
            "public_key": public_key,
            "certificate": certificate,
            "private_path": private_path,
            "public_path": public_path,
            "cert_path": cert_path if cert_path.exists() else None,
        }
        
        return self.keys[key_id]
    
    def list_keys(self) -> list:
        return list(self.keys.keys())
    
    def get_current_key(self) -> Optional[Dict[str, Any]]:
        current_keys = [k for k in self.keys.keys() if "current" in k.lower()]
        if current_keys:
            return self.keys[current_keys[0]]
        
        if self.keys:
            return list(self.keys.values())[-1]
        return None


class CertificateRotator:
    def __init__(self, key_store: KeyStore):
        self.key_store = key_store
        self.cert_generator = CertificateGenerator()
    
    def rotate_certificate(
        self,
        old_key_id: str,
        new_key_id: str,
        common_name: str = "test-auth-server.local",
    ) -> Dict[str, Any]:
        old_keys = self.key_store.load_key_pair(old_key_id)
        
        new_private, new_public = self.cert_generator.generate_rsa_key_pair()
        new_cert = self.cert_generator.generate_self_signed_cert(
            new_private,
            common_name=common_name,
        )
        
        self.key_store.save_key_pair(
            new_key_id,
            new_private,
            new_public,
            new_cert,
        )
        
        return {
            "old_key_id": old_key_id,
            "old_keys": old_keys,
            "new_key_id": new_key_id,
            "new_keys": self.key_store.load_key_pair(new_key_id),
        }
    
    def setup_dual_keys(
        self,
        old_key_id: str = "old_v1",
        new_key_id: str = "new_v2",
        common_name: str = "test-auth-server.local",
    ) -> Dict[str, Any]:
        old_private, old_public = self.cert_generator.generate_rsa_key_pair()
        old_cert = self.cert_generator.generate_self_signed_cert(
            old_private,
            common_name=common_name,
        )
        
        self.key_store.save_key_pair(
            old_key_id,
            old_private,
            old_public,
            old_cert,
        )
        
        new_private, new_public = self.cert_generator.generate_rsa_key_pair()
        new_cert = self.cert_generator.generate_self_signed_cert(
            new_private,
            common_name=common_name,
        )
        
        self.key_store.save_key_pair(
            new_key_id,
            new_private,
            new_public,
            new_cert,
        )
        
        return {
            old_key_id: self.key_store.load_key_pair(old_key_id),
            new_key_id: self.key_store.load_key_pair(new_key_id),
        }
