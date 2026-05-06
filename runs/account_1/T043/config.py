import os
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv


class ConfigError(Exception):
    pass


class Config:
    def __init__(self, env: Optional[str] = None):
        self.env = env or os.getenv("ANALYTICS_ENV", "development")
        self._load_env_file = self._get_env_file_path()
        self._load_env()
        self._validate()

    def _get_env_file_path(self) -> Path:
        base_dir = Path(__file__).parent
        env_files = [
            base_dir / f".env.{self.env}.local",
            base_dir / f".env.{self.env}",
            base_dir / ".env.local",
            base_dir / ".env",
        ]
        for env_file in env_files:
            if env_file.exists():
                return env_file
        return base_dir / ".env.example"

    def _load_env(self):
        if self._load_env_file.exists():
            load_dotenv(self._load_env_file)

    def _validate(self):
        if not self.data_dir:
            raise ConfigError("DATA_DIR environment variable is required")

    @property
    def data_dir(self) -> str:
        return os.getenv("DATA_DIR", "")

    @property
    def events_file(self) -> str:
        return os.getenv("EVENTS_FILE", "events.csv")

    @property
    def log_level(self) -> str:
        return os.getenv("LOG_LEVEL", "INFO")

    def get_events_path(self) -> Path:
        data_path = Path(self.data_dir).expanduser()
        return data_path / self.events_file

    def validate_data_path(self) -> bool:
        events_path = self.get_events_path()
        if not events_path.parent.exists():
            raise ConfigError(f"Data directory does not exist: {events_path.parent}")
        if not events_path.exists():
            raise ConfigError(f"Events file not found: {events_path}")
        return True

    def __repr__(self):
        return f"Config(env={self.env!r}, data_dir={self.data_dir!r})"
