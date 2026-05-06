import logging
import asyncio
from typing import Any, Dict, Optional, TypeVar, Callable
from dataclasses import dataclass
from datetime import datetime
import httpx
from tenacity import (
    retry,
    stop_after_attempt,
    wait_exponential,
    retry_if_exception_type,
    RetryError,
)

from app.core.config import settings
from app.core.exceptions import (
    NetworkTimeoutException,
    NetworkConnectionException,
    APIAuthenticationException,
    APIInvalidResponseException,
    APIRateLimitException,
    APICallFailedException,
)


logger = logging.getLogger(__name__)

T = TypeVar("T")


@dataclass
class APIResponse:
    status_code: int
    data: Dict[str, Any]
    headers: Dict[str, str]
    response_time_ms: float
    timestamp: str


class RealTimeDataHTTPClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        api_name: str,
        timeout: int = 10,
        max_retries: int = None,
        retry_backoff_factor: float = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.api_name = api_name
        self.timeout = timeout
        self.max_retries = max_retries or settings.HTTP_CLIENT_MAX_RETRIES
        self.retry_backoff_factor = retry_backoff_factor or settings.HTTP_CLIENT_RETRY_BACKOFF_FACTOR
        self._client: Optional[httpx.AsyncClient] = None
    
    async def __aenter__(self):
        self._client = httpx.AsyncClient(
            timeout=httpx.Timeout(self.timeout, connect=5.0),
            follow_redirects=True,
        )
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self._client:
            await self._client.aclose()
            self._client = None
    
    def _get_default_headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "RealTimeDataService/1.0",
        }
    
    def _build_url(self, endpoint: str) -> str:
        if endpoint.startswith("http"):
            return endpoint
        return f"{self.base_url}/{endpoint.lstrip('/')}"
    
    def _handle_response_errors(self, response: httpx.Response) -> None:
        if response.status_code == 401:
            raise APIAuthenticationException(api_name=self.api_name)
        
        if response.status_code == 429:
            retry_after = response.headers.get("Retry-After")
            raise APIRateLimitException(
                api_name=self.api_name,
                retry_after=int(retry_after) if retry_after else None,
            )
        
        if response.status_code >= 400:
            try:
                error_detail = response.json()
            except Exception:
                error_detail = response.text
            
            raise APICallFailedException(
                api_name=self.api_name,
                status_code=response.status_code,
                response=str(error_detail),
            )
    
    async def get(
        self,
        endpoint: str,
        params: Optional[Dict[str, Any]] = None,
        headers: Optional[Dict[str, str]] = None,
    ) -> APIResponse:
        if not self._client:
            raise RuntimeError("HTTP client not initialized. Use async context manager.")
        
        url = self._build_url(endpoint)
        request_headers = {**self._get_default_headers(), **(headers or {})}
        
        logger.info(
            f"Making GET request to {self.api_name} API",
            extra={
                "url": url,
                "params": params,
                "api_name": self.api_name,
            }
        )
        
        start_time = datetime.now()
        
        try:
            response = await self._make_request_with_retry(
                self._client.get,
                url=url,
                params=params,
                headers=request_headers,
            )
            
            response_time_ms = (datetime.now() - start_time).total_seconds() * 1000
            
            self._handle_response_errors(response)
            
            try:
                data = response.json()
            except Exception as e:
                logger.error(
                    f"Failed to parse JSON response from {self.api_name} API",
                    extra={
                        "url": url,
                        "status_code": response.status_code,
                        "response_preview": response.text[:500],
                        "error": str(e),
                    }
                )
                raise APIInvalidResponseException(
                    api_name=self.api_name,
                    response_preview=response.text[:200],
                )
            
            logger.info(
                f"Successfully received response from {self.api_name} API",
                extra={
                    "url": url,
                    "status_code": response.status_code,
                    "response_time_ms": response_time_ms,
                }
            )
            
            return APIResponse(
                status_code=response.status_code,
                data=data,
                headers=dict(response.headers),
                response_time_ms=response_time_ms,
                timestamp=datetime.now().isoformat(),
            )
            
        except httpx.TimeoutException as e:
            logger.error(
                f"Timeout error calling {self.api_name} API",
                extra={"url": url, "timeout": self.timeout, "error": str(e)}
            )
            raise NetworkTimeoutException(
                api_name=self.api_name,
                timeout_seconds=self.timeout,
            )
        
        except httpx.ConnectError as e:
            logger.error(
                f"Connection error calling {self.api_name} API",
                extra={"url": url, "error": str(e)}
            )
            raise NetworkConnectionException(
                api_name=self.api_name,
                reason=str(e),
            )
        
        except httpx.HTTPError as e:
            logger.error(
                f"HTTP error calling {self.api_name} API",
                extra={"url": url, "error": str(e)}
            )
            raise APICallFailedException(
                api_name=self.api_name,
                response=str(e),
            )
    
    async def _make_request_with_retry(
        self,
        request_func: Callable,
        **kwargs,
    ) -> httpx.Response:
        @retry(
            stop=stop_after_attempt(self.max_retries),
            wait=wait_exponential(
                multiplier=self.retry_backoff_factor,
                min=1,
                max=10,
            ),
            retry=retry_if_exception_type((
                httpx.ConnectError,
                httpx.TimeoutException,
                httpx.NetworkError,
            )),
            before_sleep=lambda retry_state: logger.warning(
                f"Retrying {self.api_name} API request (attempt {retry_state.attempt_number}/{self.max_retries})",
                extra={
                    "url": kwargs.get("url"),
                    "attempt": retry_state.attempt_number,
                }
            ),
        )
        async def do_request():
            return await request_func(**kwargs)
        
        try:
            return await do_request()
        except RetryError as e:
            last_exception = e.last_attempt.exception()
            if last_exception:
                raise last_exception
            raise APICallFailedException(
                api_name=self.api_name,
                response=f"Max retries ({self.max_retries}) exceeded",
            )


class TrafficAPIClient(RealTimeDataHTTPClient):
    def __init__(self):
        if not settings.TRAFFIC_API_URL or not settings.TRAFFIC_API_KEY:
            raise ValueError("Traffic API not configured. Set TRAFFIC_API_URL and TRAFFIC_API_KEY.")
        
        super().__init__(
            base_url=settings.TRAFFIC_API_URL,
            api_key=settings.TRAFFIC_API_KEY,
            api_name="实时地图路况",
            timeout=settings.TRAFFIC_API_TIMEOUT,
        )
    
    async def get_traffic_by_location(
        self,
        location: str,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
    ) -> APIResponse:
        params = {"location": location}
        if latitude is not None and longitude is not None:
            params["latitude"] = latitude
            params["longitude"] = longitude
        
        return await self.get("/traffic/real-time", params=params)


class BusAPIClient(RealTimeDataHTTPClient):
    def __init__(self):
        if not settings.BUS_API_URL or not settings.BUS_API_KEY:
            raise ValueError("Bus API not configured. Set BUS_API_URL and BUS_API_KEY.")
        
        super().__init__(
            base_url=settings.BUS_API_URL,
            api_key=settings.BUS_API_KEY,
            api_name="实时公交到站",
            timeout=settings.BUS_API_TIMEOUT,
        )
    
    async def get_bus_arrival(
        self,
        line_name: Optional[str] = None,
        station_name: Optional[str] = None,
        bus_id: Optional[str] = None,
    ) -> APIResponse:
        params = {}
        if line_name:
            params["line_name"] = line_name
        if station_name:
            params["station_name"] = station_name
        if bus_id:
            params["bus_id"] = bus_id
        
        return await self.get("/bus/real-time", params=params)


class WeatherAPIClient(RealTimeDataHTTPClient):
    def __init__(self):
        if not settings.WEATHER_API_URL or not settings.WEATHER_API_KEY:
            raise ValueError("Weather API not configured. Set WEATHER_API_URL and WEATHER_API_KEY.")
        
        super().__init__(
            base_url=settings.WEATHER_API_URL,
            api_key=settings.WEATHER_API_KEY,
            api_name="实时天气",
            timeout=settings.WEATHER_API_TIMEOUT,
        )
    
    async def get_weather_alert(
        self,
        location: Optional[str] = None,
        alert_type: Optional[str] = None,
        is_active: bool = True,
    ) -> APIResponse:
        params = {"is_active": is_active}
        if location:
            params["location"] = location
        if alert_type:
            params["alert_type"] = alert_type
        
        return await self.get("/weather/alert/real-time", params=params)
    
    async def get_weather_condition(
        self,
        location: Optional[str] = None,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
    ) -> APIResponse:
        params = {}
        if location:
            params["location"] = location
        if latitude is not None and longitude is not None:
            params["latitude"] = latitude
            params["longitude"] = longitude
        
        return await self.get("/weather/condition/real-time", params=params)
