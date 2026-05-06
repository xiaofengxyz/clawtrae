import pytest
from datetime import datetime
from unittest.mock import MagicMock, patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.core.exceptions import (
    OfflineEnvironmentException,
    DataSourceUnavailableException,
    ServiceUnavailableException,
)
from app.db.database import Base
from app.services.base import ServiceCapability
from app.services.traffic_service import TrafficConditionService
from app.services.bus_service import BusArrivalService
from app.services.weather_service import WeatherAlertService, WeatherConditionService


@pytest.fixture
def test_db():
    engine = create_engine("sqlite:///:memory:")
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


class TestServiceCapabilityOfflineEnvironment:
    """测试离线环境下的服务能力边界"""

    @pytest.fixture(autouse=True)
    def setup_offline_settings(self):
        with patch("app.core.config.settings", Settings(REAL_TIME_DATA_ENABLED=False)):
            yield

    def test_traffic_service_status_offline(self, test_db):
        """测试路况服务在离线环境下的状态"""
        service = TrafficConditionService(test_db)
        status = service.get_service_status()
        
        assert status.is_available is False
        assert status.capability == ServiceCapability.OFFLINE_ENVIRONMENT
        assert "完全离线环境" in status.reason
        assert "实时地图路况数据" in status.reason

    def test_bus_service_status_offline(self, test_db):
        """测试公交服务在离线环境下的状态"""
        service = BusArrivalService(test_db)
        status = service.get_service_status()
        
        assert status.is_available is False
        assert status.capability == ServiceCapability.OFFLINE_ENVIRONMENT
        assert "实时公交到站数据" in status.reason

    def test_weather_alert_service_status_offline(self, test_db):
        """测试天气预警服务在离线环境下的状态"""
        service = WeatherAlertService(test_db)
        status = service.get_service_status()
        
        assert status.is_available is False
        assert status.capability == ServiceCapability.OFFLINE_ENVIRONMENT
        assert "实时天气预警数据" in status.reason

    def test_weather_condition_service_status_offline(self, test_db):
        """测试天气状况服务在离线环境下的状态"""
        service = WeatherConditionService(test_db)
        status = service.get_service_status()
        
        assert status.is_available is False
        assert status.capability == ServiceCapability.OFFLINE_ENVIRONMENT
        assert "实时天气状况数据" in status.reason

    def test_traffic_service_ensure_available_raises(self, test_db):
        """测试路况服务 ensure_available 在离线环境下抛出异常"""
        service = TrafficConditionService(test_db)
        
        with pytest.raises(OfflineEnvironmentException) as exc_info:
            service.ensure_available()
        
        assert "实时地图路况数据" in str(exc_info.value)
        assert exc_info.value.status_code == 503
        assert exc_info.value.error_code == "OFFLINE_ENVIRONMENT"

    def test_bus_service_ensure_available_raises(self, test_db):
        """测试公交服务 ensure_available 在离线环境下抛出异常"""
        service = BusArrivalService(test_db)
        
        with pytest.raises(OfflineEnvironmentException) as exc_info:
            service.ensure_available()
        
        assert "实时公交到站数据" in str(exc_info.value)

    def test_get_real_time_data_raises_offline(self, test_db):
        """测试 get_real_time_data 在离线环境下抛出异常"""
        service = TrafficConditionService(test_db)
        
        with pytest.raises(OfflineEnvironmentException):
            service.get_real_time_data(location="北京")

    def test_service_returns_required_dependencies(self, test_db):
        """测试服务返回所需依赖列表"""
        service = TrafficConditionService(test_db)
        status = service.get_service_status()
        
        assert len(status.required_dependencies) > 0
        assert "外部网络连接" in status.required_dependencies
        assert "地图数据API" in " ".join(status.required_dependencies)


class TestServiceCapabilityDataSourceMissing:
    """测试数据源未配置时的服务能力边界"""

    @pytest.fixture(autouse=True)
    def setup_enabled_but_no_source(self):
        with patch("app.core.config.settings", Settings(REAL_TIME_DATA_ENABLED=True, REAL_TIME_DATA_SOURCE=None)):
            yield

    def test_service_status_data_source_missing(self, test_db):
        """测试数据源未配置时的服务状态"""
        service = TrafficConditionService(test_db)
        status = service.get_service_status()
        
        assert status.is_available is False
        assert status.capability == ServiceCapability.DATA_SOURCE_MISSING
        assert "未配置" in status.reason

    def test_ensure_available_raises_data_source(self, test_db):
        """测试 ensure_available 在数据源未配置时抛出异常"""
        service = TrafficConditionService(test_db)
        
        with pytest.raises(DataSourceUnavailableException) as exc_info:
            service.ensure_available()
        
        assert exc_info.value.error_code == "DATA_SOURCE_MISSING"


class TestServiceCapabilityAvailable:
    """测试服务可用时的状态（理论情况）"""

    @pytest.fixture(autouse=True)
    def setup_available(self):
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            REAL_TIME_DATA_SOURCE="https://api.example.com/traffic"
        )):
            yield

    def test_service_status_available(self, test_db):
        """测试服务配置正确时的状态"""
        service = TrafficConditionService(test_db)
        status = service.get_service_status()
        
        assert status.capability == ServiceCapability.AVAILABLE
        assert status.is_available is True

    def test_ensure_available_passes(self, test_db):
        """测试 ensure_available 在配置正确时不抛出异常"""
        service = TrafficConditionService(test_db)
        
        try:
            service.ensure_available()
        except Exception:
            pytest.fail("ensure_available should not raise when service is available")


class TestOfflineEnvironmentException:
    """测试离线环境异常类"""

    def test_exception_contains_detailed_message(self):
        """测试异常包含详细消息"""
        exc = OfflineEnvironmentException(data_type="测试数据类型")
        
        assert "测试数据类型" in str(exc)
        assert "完全离线环境" in str(exc)
        assert exc.status_code == 503
        assert exc.error_code == "OFFLINE_ENVIRONMENT"

    def test_exception_to_dict(self):
        """测试异常 to_dict 方法"""
        exc = OfflineEnvironmentException(data_type="路况数据")
        result = exc.to_dict()
        
        assert result["error_code"] == "OFFLINE_ENVIRONMENT"
        assert result["status_code"] == 503
        assert "路况数据" in result["detail"]


class TestServiceStatusConfiguration:
    """测试服务状态中的配置信息"""

    @pytest.fixture(autouse=True)
    def setup_offline(self):
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=False,
            REAL_TIME_DATA_SOURCE=None
        )):
            yield

    def test_status_contains_configuration(self, test_db):
        """测试服务状态包含配置信息"""
        service = TrafficConditionService(test_db)
        status = service.get_service_status()
        
        assert "REAL_TIME_DATA_ENABLED" in status.configuration
        assert "REAL_TIME_DATA_SOURCE" in status.configuration
        assert status.configuration["REAL_TIME_DATA_ENABLED"] is False

    def test_bus_service_required_dependencies(self, test_db):
        """测试公交服务所需依赖"""
        service = BusArrivalService(test_db)
        status = service.get_service_status()
        
        assert any("公交" in dep for dep in status.required_dependencies)

    def test_weather_service_required_dependencies(self, test_db):
        """测试天气服务所需依赖"""
        service = WeatherAlertService(test_db)
        status = service.get_service_status()
        
        assert any("气象" in dep for dep in status.required_dependencies)
