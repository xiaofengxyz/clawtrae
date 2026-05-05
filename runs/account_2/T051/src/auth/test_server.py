import json
import time
import secrets
import threading
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, quote
from typing import Dict, Any, Optional, Callable

try:
    from .signature import SignatureVerifier, SignatureUtils
    from .base import SignatureAlgorithm
    SIGNATURE_AVAILABLE = True
except ImportError:
    SIGNATURE_AVAILABLE = False


class TestAuthRequestHandler(BaseHTTPRequestHandler):
    server_config: Dict[str, Any] = {}
    signature_verifier: Any = None
    callbacks: Dict[str, Any] = {}
    
    def log_message(self, format: str, *args: Any) -> None:
        if self.server_config.get("debug", False):
            super().log_message(format, *args)
    
    def _send_json_response(self, status_code: int, data: Dict[str, Any]) -> None:
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode("utf-8"))
    
    def _parse_request_data(self) -> Dict[str, Any]:
        content_length = int(self.headers.get("Content-Length", 0))
        if content_length > 0:
            body = self.rfile.read(content_length).decode("utf-8")
            content_type = self.headers.get("Content-Type", "")
            
            if "application/json" in content_type:
                return json.loads(body)
            elif "application/x-www-form-urlencoded" in content_type:
                return {k: v[0] if len(v) == 1 else v for k, v in parse_qs(body).items()}
        
        return {}
    
    def _parse_query_params(self) -> Dict[str, Any]:
        parsed = urlparse(self.path)
        query_params = parse_qs(parsed.query)
        return {k: v[0] if len(v) == 1 else v for k, v in query_params.items()}
    
    def _verify_request_signature(self, params: Dict[str, Any]) -> bool:
        if not self.server_config.get("verify_signature", False):
            return True
        
        if not SIGNATURE_AVAILABLE:
            return True
        
        signature = params.get("signature", "")
        if not signature:
            return False
        
        app_secret = self.server_config.get("app_secret", "")
        public_key = self.server_config.get("public_key", "")
        
        if self.server_config.get("signature_algorithm") == SignatureAlgorithm.HMAC_SHA256:
            key = app_secret
        else:
            key = public_key
        
        if not key:
            return False
        
        try:
            params_to_verify = {k: v for k, v in params.items() if k != "signature"}
            return self.signature_verifier.verify(params_to_verify, signature, key)
        except Exception:
            return False
    
    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query_params = self._parse_query_params()
        
        if path == "/authorize":
            self._handle_authorize(query_params)
        elif path == "/userinfo":
            self._handle_userinfo(query_params)
        elif path == "/callback":
            self._handle_callback(query_params)
        elif path == "/public-key":
            self._handle_public_key()
        elif path == "/health":
            self._send_json_response(200, {"status": "ok", "timestamp": int(time.time())})
        else:
            self._send_json_response(404, {"error": "not_found", "error_description": "路径不存在"})
    
    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        body_params = self._parse_request_data()
        query_params = self._parse_query_params()
        
        all_params = {**query_params, **body_params}
        
        if path == "/token":
            self._handle_token(all_params)
        elif path == "/callback":
            self._handle_callback(all_params)
        elif path == "/rotate-cert":
            self._handle_rotate_cert(all_params)
        else:
            self._send_json_response(404, {"error": "not_found", "error_description": "路径不存在"})
    
    def _handle_authorize(self, params: Dict[str, Any]) -> None:
        redirect_uri = params.get("redirect_uri", "")
        state = params.get("state", "")
        app_key = params.get("app_key", "")
        
        expected_app_key = self.server_config.get("app_key", "test_app_key")
        if app_key != expected_app_key:
            if redirect_uri:
                error_desc = quote("无效的app_key", safe="")
                error_url = f"{redirect_uri}?error=invalid_app_key&error_description={error_desc}&state={quote(state, safe='')}"
                self.send_response(302)
                self.send_header("Location", error_url)
                self.end_headers()
                return
            self._send_json_response(400, {"error": "invalid_app_key", "error_description": "无效的app_key"})
            return
        
        if self.server_config.get("simulate_deny", False):
            if redirect_uri:
                error_desc = quote("用户拒绝授权", safe="")
                error_url = f"{redirect_uri}?error=access_denied&error_description={error_desc}&state={quote(state, safe='')}"
                self.send_response(302)
                self.send_header("Location", error_url)
                self.end_headers()
                return
            self._send_json_response(403, {"error": "access_denied", "error_description": "用户拒绝授权"})
            return
        
        auth_code = "auth_code_" + secrets.token_urlsafe(16)
        self.callbacks[auth_code] = {
            "state": state,
            "app_key": app_key,
            "redirect_uri": redirect_uri,
            "created_at": time.time(),
        }
        
        if redirect_uri:
            callback_url = f"{redirect_uri}?code={auth_code}&state={state}"
            self.send_response(302)
            self.send_header("Location", callback_url)
            self.end_headers()
            return
        
        self._send_json_response(200, {
            "code": auth_code,
            "state": state,
            "redirect_uri": redirect_uri,
        })
    
    def _handle_token(self, params: Dict[str, Any]) -> None:
        code = params.get("code", "")
        grant_type = params.get("grant_type", "")
        app_key = params.get("app_key", "")
        
        if self.server_config.get("verify_signature", False):
            if not self._verify_request_signature(params):
                self._send_json_response(401, {
                    "error": "invalid_signature",
                    "error_description": "签名验证失败"
                })
                return
        
        expected_app_key = self.server_config.get("app_key", "test_app_key")
        if app_key != expected_app_key:
            self._send_json_response(401, {
                "error": "invalid_client",
                "error_description": "无效的客户端凭证"
            })
            return
        
        if grant_type != "authorization_code":
            self._send_json_response(400, {
                "error": "unsupported_grant_type",
                "error_description": "不支持的授权类型"
            })
            return
        
        if not code or code not in self.callbacks:
            self._send_json_response(400, {
                "error": "invalid_grant",
                "error_description": "无效的授权码"
            })
            return
        
        if time.time() - self.callbacks[code]["created_at"] > 60:
            del self.callbacks[code]
            self._send_json_response(400, {
                "error": "invalid_grant",
                "error_description": "授权码已过期"
            })
            return
        
        del self.callbacks[code]
        
        access_token = "access_token_" + secrets.token_urlsafe(32)
        refresh_token = "refresh_token_" + secrets.token_urlsafe(32)
        
        response = {
            "access_token": access_token,
            "token_type": "Bearer",
            "expires_in": 7200,
            "refresh_token": refresh_token,
            "scope": "openid profile",
        }
        
        if self.server_config.get("include_id_token", False):
            response["id_token"] = "id_token_" + secrets.token_urlsafe(32)
        
        self._send_json_response(200, response)
    
    def _handle_userinfo(self, params: Dict[str, Any]) -> None:
        auth_header = self.headers.get("Authorization", "")
        access_token = None
        
        if auth_header.startswith("Bearer "):
            access_token = auth_header[7:]
        else:
            access_token = params.get("access_token", "")
        
        if not access_token or not access_token.startswith("access_token_"):
            self._send_json_response(401, {
                "error": "invalid_token",
                "error_description": "无效的访问令牌"
            })
            return
        
        user_info = {
            "user_id": "user_" + secrets.token_hex(8),
            "user_name": self.server_config.get("test_user_name", "张三"),
            "org_name": self.server_config.get("test_org_name", "某某测试单位"),
            "org_code": "ORG_" + secrets.token_hex(4),
            "auth_level": self.server_config.get("test_auth_level", "L3"),
        }
        
        extra_attrs = self.server_config.get("extra_user_attrs", {})
        user_info.update(extra_attrs)
        
        self._send_json_response(200, user_info)
    
    def _handle_callback(self, params: Dict[str, Any]) -> None:
        self._send_json_response(200, {
            "status": "callback_received",
            "params": params,
            "timestamp": int(time.time()),
        })
    
    def _handle_public_key(self) -> None:
        public_key = self.server_config.get("public_key", "")
        if not public_key:
            self._send_json_response(404, {
                "error": "not_found",
                "error_description": "公钥未配置"
            })
            return
        
        self._send_json_response(200, {
            "public_key": public_key,
            "key_id": self.server_config.get("key_id", "current"),
            "algorithm": self.server_config.get("signature_algorithm", "RSA-SHA256"),
        })
    
    def _handle_rotate_cert(self, params: Dict[str, Any]) -> None:
        new_public_key = params.get("new_public_key", "")
        new_private_key = params.get("new_private_key", "")
        new_key_id = params.get("new_key_id", "new_v2")
        
        if not new_public_key:
            self._send_json_response(400, {
                "error": "missing_key",
                "error_description": "缺少新的公钥"
            })
            return
        
        old_public_key = self.server_config.get("public_key", "")
        old_key_id = self.server_config.get("key_id", "current")
        
        self.server_config["old_public_key"] = old_public_key
        self.server_config["old_key_id"] = old_key_id
        self.server_config["public_key"] = new_public_key
        self.server_config["private_key"] = new_private_key
        self.server_config["key_id"] = new_key_id
        
        self._send_json_response(200, {
            "status": "rotated",
            "old_key_id": old_key_id,
            "new_key_id": new_key_id,
            "timestamp": int(time.time()),
        })


class TestAuthServer:
    def __init__(
        self,
        host: str = "127.0.0.1",
        port: int = 8888,
        app_key: str = "test_app_key",
        app_secret: str = "test_app_secret",
        signature_algorithm: Any = None,
        public_key: Optional[str] = None,
        private_key: Optional[str] = None,
        debug: bool = False,
    ):
        self.host = host
        self.port = port
        self.server: Optional[HTTPServer] = None
        self.thread: Optional[threading.Thread] = None
        self.debug = debug
        
        TestAuthRequestHandler.server_config = {
            "app_key": app_key,
            "app_secret": app_secret,
            "signature_algorithm": signature_algorithm or SignatureAlgorithm.HMAC_SHA256,
            "public_key": public_key,
            "private_key": private_key,
            "key_id": "current",
            "verify_signature": False,
            "debug": debug,
        }
        
        if SIGNATURE_AVAILABLE:
            TestAuthRequestHandler.signature_verifier = SignatureVerifier(
                signature_algorithm or SignatureAlgorithm.HMAC_SHA256
            )
        
        TestAuthRequestHandler.callbacks = {}
    
    def start(self) -> "TestAuthServer":
        self.server = HTTPServer((self.host, self.port), TestAuthRequestHandler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        if self.debug:
            print(f"测试服务器已启动: http://{self.host}:{self.port}")
        return self
    
    def stop(self) -> None:
        if self.server:
            self.server.shutdown()
            self.server = None
        if self.thread:
            self.thread.join(timeout=2)
            self.thread = None
    
    def __enter__(self) -> "TestAuthServer":
        return self.start()
    
    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.stop()
    
    def get_base_url(self) -> str:
        return f"http://{self.host}:{self.port}"
    
    def get_auth_endpoint(self) -> str:
        return f"{self.get_base_url()}/authorize"
    
    def get_token_endpoint(self) -> str:
        return f"{self.get_base_url()}/token"
    
    def get_user_info_endpoint(self) -> str:
        return f"{self.get_base_url()}/userinfo"
    
    def get_public_key_endpoint(self) -> str:
        return f"{self.get_base_url()}/public-key"
    
    def get_callback_endpoint(self) -> str:
        return f"{self.get_base_url()}/callback"
    
    def configure(
        self,
        verify_signature: Optional[bool] = None,
        simulate_deny: Optional[bool] = None,
        test_user_name: Optional[str] = None,
        test_org_name: Optional[str] = None,
        test_auth_level: Optional[str] = None,
        include_id_token: Optional[bool] = None,
        extra_user_attrs: Optional[Dict[str, Any]] = None,
    ) -> None:
        if verify_signature is not None:
            TestAuthRequestHandler.server_config["verify_signature"] = verify_signature
        if simulate_deny is not None:
            TestAuthRequestHandler.server_config["simulate_deny"] = simulate_deny
        if test_user_name is not None:
            TestAuthRequestHandler.server_config["test_user_name"] = test_user_name
        if test_org_name is not None:
            TestAuthRequestHandler.server_config["test_org_name"] = test_org_name
        if test_auth_level is not None:
            TestAuthRequestHandler.server_config["test_auth_level"] = test_auth_level
        if include_id_token is not None:
            TestAuthRequestHandler.server_config["include_id_token"] = include_id_token
        if extra_user_attrs is not None:
            TestAuthRequestHandler.server_config["extra_user_attrs"] = extra_user_attrs
    
    def rotate_certificate(
        self,
        new_public_key: str,
        new_private_key: Optional[str] = None,
        new_key_id: str = "new_v2",
    ) -> Dict[str, Any]:
        import requests
        
        url = self.get_base_url() + "/rotate-cert"
        response = requests.post(url, json={
            "new_public_key": new_public_key,
            "new_private_key": new_private_key,
            "new_key_id": new_key_id,
        })
        return response.json()
