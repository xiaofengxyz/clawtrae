import pytest
from unittest.mock import patch
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.core.config import Settings


client = TestClient(app)


class TestHealthEndpoint:
    """测试健康检查端点"""

    def test_health_returns_offline_status(self):
        """测试健康检查端点返回离线状态"""
        response = client.get("/health")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["ok"] is True
        assert "environment" in data
        assert data["environment"]["is_offline"] is True
        assert data["environment"]["REAL_TIME_DATA_ENABLED"] is False


class TestStatusEndpoints:
    """测试服务状态端点"""

    def test_status_overview(self):
        """测试服务状态概览"""
        response = client.get("/api/v1/status/overview")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert "data" in data
        assert "environment_status" in data["data"]
        assert data["data"]["environment_status"]["is_offline"] is True
        
        assert "real_time_data_services" in data["data"]
        services = data["data"]["real_time_data_services"]
        
        assert "traffic" in services
        assert services["traffic"]["enabled"] is False
        assert "required_dependencies" in services["traffic"]
        
        assert "bus" in services
        assert services["bus"]["enabled"] is False
        
        assert "weather_alert" in services
        assert services["weather_alert"]["enabled"] is False
        
        assert "weather_condition" in services
        assert services["weather_condition"]["enabled"] is False
        
        assert "limitations" in data["data"]
        assert "requirements" in data["data"]["limitations"]
        assert len(data["data"]["limitations"]["requirements"]) == 5

    def test_status_all_services(self):
        """测试获取所有服务状态"""
        response = client.get("/api/v1/status/all")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert len(data["data"]) == 4
        
        for service in data["data"]:
            assert service["is_available"] is False
            assert "service_name" in service
            assert "availability_reason" in service
            assert "required_dependencies" in service
            assert "configuration_status" in service

    def test_status_traffic_service(self):
        """测试路况服务状态"""
        response = client.get("/api/v1/status/traffic")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert data["data"]["is_available"] is False
        assert "实时地图路况数据" in data["data"]["availability_reason"]

    def test_status_bus_service(self):
        """测试公交服务状态"""
        response = client.get("/api/v1/status/bus")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert data["data"]["is_available"] is False
        assert "实时公交到站数据" in data["data"]["availability_reason"]

    def test_status_weather_alert_service(self):
        """测试天气预警服务状态"""
        response = client.get("/api/v1/status/weather-alert")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert data["data"]["is_available"] is False
        assert "实时天气预警数据" in data["data"]["availability_reason"]

    def test_status_weather_condition_service(self):
        """测试天气状况服务状态"""
        response = client.get("/api/v1/status/weather-condition")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert data["data"]["is_available"] is False
        assert "实时天气状况数据" in data["data"]["availability_reason"]


class TestRealTimeDataEndpointsOffline:
    """测试实时数据端点在离线环境下的行为"""

    def test_traffic_real_time_returns_503(self):
        """测试路况实时数据端点在离线环境下返回503"""
        response = client.get("/api/v1/traffic/real-time?location=北京")
        
        assert response.status_code == 503
        data = response.json()
        
        assert data["error_code"] == "OFFLINE_ENVIRONMENT"
        assert "实时地图路况数据" in data["message"]
        assert "details" in data
        assert "environment_status" in data["details"]
        assert data["details"]["environment_status"]["is_offline"] is True
        assert "required_dependencies" in data["details"]["environment_status"]
        assert len(data["details"]["environment_status"]["required_dependencies"]) == 5

    def test_bus_real_time_returns_503(self):
        """测试公交实时数据端点在离线环境下返回503"""
        response = client.get("/api/v1/bus/real-time?line_name=1路")
        
        assert response.status_code == 503
        data = response.json()
        
        assert data["error_code"] == "OFFLINE_ENVIRONMENT"
        assert "实时公交到站数据" in data["message"]

    def test_weather_alert_real_time_returns_503(self):
        """测试天气预警实时数据端点在离线环境下返回503"""
        response = client.get("/api/v1/weather/alert/real-time?location=上海")
        
        assert response.status_code == 503
        data = response.json()
        
        assert data["error_code"] == "OFFLINE_ENVIRONMENT"
        assert "实时天气预警数据" in data["message"]

    def test_weather_condition_real_time_returns_503(self):
        """测试天气状况实时数据端点在离线环境下返回503"""
        response = client.get("/api/v1/weather/condition/real-time?location=深圳")
        
        assert response.status_code == 503
        data = response.json()
        
        assert data["error_code"] == "OFFLINE_ENVIRONMENT"
        assert "实时天气状况数据" in data["message"]


class TestErrorResponseFormat:
    """测试错误响应格式"""

    def test_offline_error_response_contains_required_fields(self):
        """测试离线错误响应包含必要字段"""
        response = client.get("/api/v1/traffic/real-time")
        
        assert response.status_code == 503
        data = response.json()
        
        required_fields = ["code", "message", "error_code", "details", "timestamp"]
        for field in required_fields:
            assert field in data
        
        assert data["code"] == 503
        assert data["error_code"] == "OFFLINE_ENVIRONMENT"
        
        details = data["details"]
        assert "path" in details
        assert "method" in details
        assert "timestamp" in details
        assert "environment_status" in details
        
        env_status = details["environment_status"]
        assert env_status["is_offline"] is True
        assert "REAL_TIME_DATA_ENABLED" in env_status
        assert "REAL_TIME_DATA_SOURCE" in env_status
        assert "required_dependencies" in env_status


class TestCrudEndpoints:
    """测试CRUD端点（应该可用，不依赖实时数据）"""

    def test_list_traffic_returns_empty(self):
        """测试路况列表返回空"""
        response = client.get("/api/v1/traffic/")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert "data" in data
        assert "items" in data["data"]
        assert data["data"]["total"] == 0

    def test_list_bus_returns_empty(self):
        """测试公交列表返回空"""
        response = client.get("/api/v1/bus/")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert data["data"]["total"] == 0

    def test_list_weather_alerts_returns_empty(self):
        """测试天气预警列表返回空"""
        response = client.get("/api/v1/weather/alert")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["code"] == 200
        assert data["data"]["total"] == 0

    def test_get_nonexistent_traffic_returns_404(self):
        """测试获取不存在的路况记录返回404"""
        response = client.get("/api/v1/traffic/99999")
        
        assert response.status_code == 404
        data = response.json()
        
        assert data["error_code"] == "RESOURCE_NOT_FOUND"


class TestValidationError:
    """测试参数验证错误"""

    def test_invalid_page_param_returns_422(self):
        """测试无效的页码参数返回422"""
        response = client.get("/api/v1/traffic/?page=0")
        
        assert response.status_code == 422
        data = response.json()
        
        assert data["error_code"] == "VALIDATION_ERROR"


class TestDataSourceMissingScenario:
    """测试数据源未配置但启用了功能的场景"""

    def test_data_source_missing_returns_correct_error(self):
        """测试数据源未配置时的错误"""
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            REAL_TIME_DATA_SOURCE=None
        )):
            response = client.get("/api/v1/traffic/real-time")
            
            assert response.status_code == 503
            data = response.json()
            
            assert data["error_code"] == "DATA_SOURCE_MISSING"
