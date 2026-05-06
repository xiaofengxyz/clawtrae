import pytest
from datetime import datetime, timedelta
from unittest.mock import MagicMock, patch, AsyncMock

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.db.database import Base
from app.services.base import (
    DataFreshnessStatus,
    DataFreshnessInfo,
    BaseRealTimeService,
    ServiceCapability,
)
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


class TestDataFreshnessStatus:
    """测试数据新鲜度状态枚举"""

    def test_freshness_status_values(self):
        """测试新鲜度状态枚举值"""
        assert DataFreshnessStatus.FRESH == "fresh"
        assert DataFreshnessStatus.STALE == "stale"
        assert DataFreshnessStatus.EXPIRED == "expired"
        assert DataFreshnessStatus.UNKNOWN == "unknown"


class TestDataFreshnessInfo:
    """测试数据新鲜度信息类"""

    def test_to_dict_contains_all_fields(self):
        """测试 to_dict 方法包含所有必要字段"""
        now = datetime.utcnow()
        info = DataFreshnessInfo(
            data_type="测试数据",
            status=DataFreshnessStatus.FRESH,
            last_fetch_time=now,
            data_timestamp=now - timedelta(seconds=60),
            max_allowed_age_seconds=300,
            actual_age_seconds=60.0,
            is_offline_mode=False,
            verification_details={"test": "value"},
        )
        
        result = info.to_dict()
        
        assert result["data_type"] == "测试数据"
        assert result["status"] == "fresh"
        assert result["is_fresh"] is True
        assert result["max_allowed_age_seconds"] == 300
        assert result["actual_age_seconds"] == 60.0
        assert result["is_offline_mode"] is False
        assert "verification_details" in result
        assert result["verification_details"]["test"] == "value"
    
    def test_to_dict_handles_none_values(self):
        """测试 to_dict 处理 None 值"""
        info = DataFreshnessInfo(
            data_type="测试数据",
            status=DataFreshnessStatus.UNKNOWN,
            is_offline_mode=True,
        )
        
        result = info.to_dict()
        
        assert result["last_fetch_time"] is None
        assert result["data_timestamp"] is None
        assert result["actual_age_seconds"] is None
        assert result["is_offline_mode"] is True
        assert result["is_fresh"] is False


class TestServiceDataFreshnessOffline:
    """测试离线环境下的数据新鲜度"""

    @pytest.fixture(autouse=True)
    def setup_offline_settings(self):
        with patch("app.core.config.settings", Settings(REAL_TIME_DATA_ENABLED=False)):
            yield

    def test_offline_mode_freshness_info(self, test_db):
        """测试离线模式下的新鲜度信息"""
        service = TrafficConditionService(test_db)
        status = service.get_service_status()
        
        assert status.data_freshness is not None
        assert status.data_freshness.is_offline_mode is True
        assert status.data_freshness.status == DataFreshnessStatus.UNKNOWN
    
    def test_verify_data_freshness_in_offline_mode(self, test_db):
        """测试离线模式下验证数据新鲜度"""
        service = BusArrivalService(test_db)
        
        freshness = service.verify_data_freshness()
        
        assert freshness.is_offline_mode is True
        assert freshness.status == DataFreshnessStatus.UNKNOWN


class TestServiceDataFreshnessWithData:
    """测试有数据时的新鲜度验证"""

    @pytest.fixture(autouse=True)
    def setup_enabled(self):
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            TRAFFIC_API_URL="https://test.api",
            TRAFFIC_API_KEY="test_key",
        )):
            yield

    def test_verify_data_freshness_with_timestamp(self, test_db):
        """测试使用时间戳验证数据新鲜度"""
        service = TrafficConditionService(test_db)
        
        now = datetime.utcnow()
        freshness = service.verify_data_freshness(data_timestamp=now)
        
        assert freshness.status == DataFreshnessStatus.FRESH
        assert freshness.is_fresh is True
        assert freshness.actual_age_seconds is not None
        assert freshness.actual_age_seconds < 10
    
    def test_freshness_status_transitions(self, test_db):
        """测试新鲜度状态转换"""
        service = WeatherConditionService(test_db)
        
        now = datetime.utcnow()
        
        fresh_time = now - timedelta(seconds=60)
        freshness = service.verify_data_freshness(data_timestamp=fresh_time)
        assert freshness.status == DataFreshnessStatus.FRESH
        
        stale_time = now - timedelta(seconds=600)
        freshness = service.verify_data_freshness(data_timestamp=stale_time)
        assert freshness.status == DataFreshnessStatus.STALE
        
        expired_time = now - timedelta(seconds=2000)
        freshness = service.verify_data_freshness(data_timestamp=expired_time)
        assert freshness.status == DataFreshnessStatus.EXPIRED
    
    def test_fetch_count_tracking(self, test_db):
        """测试获取次数追踪"""
        service = WeatherAlertService(test_db)
        
        status = service.get_service_status()
        assert status.data_freshness.verification_details["fetch_count"] == 0
        assert status.data_freshness.verification_details["fetch_failures"] == 0
    
    def test_service_status_includes_freshness(self, test_db):
        """测试服务状态包含新鲜度信息"""
        service = TrafficConditionService(test_db)
        
        status = service.get_service_status()
        
        assert status.data_freshness is not None
        assert "data_freshness" in status.to_dict()


class TestBaseCRUDService:
    """测试通用CRUD基类"""

    @pytest.fixture(autouse=True)
    def setup_enabled(self):
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            TRAFFIC_API_URL="https://test.api",
            TRAFFIC_API_KEY="test_key",
        )):
            yield

    def test_update_method_from_base(self, test_db):
        """测试基类提供的 update 方法"""
        from app.models.traffic import TrafficCondition
        from app.schemas.traffic import TrafficConditionCreate, TrafficConditionUpdate
        
        service = TrafficConditionService(test_db)
        
        create_data = TrafficConditionCreate(
            location="北京",
            status="畅通",
            data_timestamp=datetime.utcnow(),
        )
        db_obj = service.create(create_data)
        original_id = db_obj.id
        
        update_data = TrafficConditionUpdate(
            status="拥堵",
        )
        updated = service.update(original_id, update_data)
        
        assert updated is not None
        assert updated.id == original_id
        assert updated.status == "拥堵"
    
    def test_delete_method_from_base(self, test_db):
        """测试基类提供的 delete 方法"""
        from app.models.traffic import TrafficCondition
        from app.schemas.traffic import TrafficConditionCreate
        
        service = TrafficConditionService(test_db)
        
        create_data = TrafficConditionCreate(
            location="上海",
            status="缓行",
            data_timestamp=datetime.utcnow(),
        )
        db_obj = service.create(create_data)
        obj_id = db_obj.id
        
        assert service.get_by_id(obj_id) is not None
        
        result = service.delete(obj_id)
        
        assert result is True
        assert service.get_by_id(obj_id) is None
    
    def test_delete_nonexistent_returns_false(self, test_db):
        """测试删除不存在的记录返回 False"""
        service = TrafficConditionService(test_db)
        
        result = service.delete(99999)
        
        assert result is False
    
    def test_update_nonexistent_returns_none(self, test_db):
        """测试更新不存在的记录返回 None"""
        from app.schemas.traffic import TrafficConditionUpdate
        
        service = TrafficConditionService(test_db)
        
        update_data = TrafficConditionUpdate(status="测试")
        result = service.update(99999, update_data)
        
        assert result is None


class TestRealTimeDataFreshnessVerification:
    """测试实时数据获取时的新鲜度验证"""

    @pytest.fixture(autouse=True)
    def setup_enabled(self):
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            TRAFFIC_API_URL="https://test.api",
            TRAFFIC_API_KEY="test_key",
        )):
            yield

    @pytest.mark.asyncio
    async def test_get_real_time_data_adds_freshness_verification(self, test_db):
        """测试 get_real_time_data 添加新鲜度验证信息"""
        service = TrafficConditionService(test_db)
        
        mock_api_response = MagicMock()
        mock_api_response.timestamp = datetime.utcnow().isoformat()
        mock_api_response.response_time_ms = 150
        mock_api_response.data = {"status": "畅通", "congestion_level": 1}
        
        with patch.object(service, '_fetch_real_time_data', new_callable=AsyncMock) as mock_fetch:
            mock_fetch.return_value = {
                "location": "北京",
                "status": "畅通",
                "fetch_timestamp": datetime.utcnow().isoformat(),
            }
            
            with patch.object(service, 'ensure_available'):
                result = await service.get_real_time_data(location="北京")
        
        assert "_freshness_verification" in result
        freshness = result["_freshness_verification"]
        
        assert freshness["status"] == "fresh"
        assert freshness["is_fresh"] is True
        assert "verification_details" in freshness
        assert freshness["verification_details"]["fetch_count"] == 1

    @pytest.mark.asyncio
    async def test_fetch_failure_tracking(self, test_db):
        """测试获取失败追踪"""
        service = TrafficConditionService(test_db)
        
        with patch.object(service, '_fetch_real_time_data', new_callable=AsyncMock) as mock_fetch:
            mock_fetch.side_effect = Exception("Test error")
            
            with patch.object(service, 'ensure_available'):
                with pytest.raises(Exception):
                    await service.get_real_time_data(location="北京")
        
        status = service.get_service_status()
        assert status.data_freshness.verification_details["fetch_failures"] == 1


class TestServiceConfigurationCheck:
    """测试服务配置检查逻辑"""

    def test_traffic_service_uses_correct_identifier(self, test_db):
        """测试路况服务使用正确的配置标识符"""
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            TRAFFIC_API_URL="https://test.api",
            TRAFFIC_API_KEY="test_key",
        )) as mock_settings:
            mock_settings.is_traffic_service_available = MagicMock(return_value=True)
            
            service = TrafficConditionService(test_db)
            service._is_service_configured()
            
            mock_settings.is_traffic_service_available.assert_called_once()

    def test_bus_service_uses_correct_identifier(self, test_db):
        """测试公交服务使用正确的配置标识符"""
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            BUS_API_URL="https://test.api",
            BUS_API_KEY="test_key",
        )) as mock_settings:
            mock_settings.is_bus_service_available = MagicMock(return_value=True)
            
            service = BusArrivalService(test_db)
            service._is_service_configured()
            
            mock_settings.is_bus_service_available.assert_called_once()

    def test_weather_services_use_correct_identifier(self, test_db):
        """测试天气服务使用正确的配置标识符"""
        with patch("app.core.config.settings", Settings(
            REAL_TIME_DATA_ENABLED=True,
            WEATHER_API_URL="https://test.api",
            WEATHER_API_KEY="test_key",
        )) as mock_settings:
            mock_settings.is_weather_service_available = MagicMock(return_value=True)
            
            alert_service = WeatherAlertService(test_db)
            alert_service._is_service_configured()
            
            condition_service = WeatherConditionService(test_db)
            condition_service._is_service_configured()
            
            assert mock_settings.is_weather_service_available.call_count == 2
