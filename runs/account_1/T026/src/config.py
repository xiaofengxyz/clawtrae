import os
from enum import Enum
from pathlib import Path
from typing import Optional, Dict, Any, List
from dataclasses import dataclass, field
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class LogLevel(str, Enum):
    DEBUG = "DEBUG"
    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"


class OutputFormat(str, Enum):
    TEXT = "text"
    JSON = "json"
    YAML = "yaml"


@dataclass
class BatchImportConfig:
    default_format: str = "json"
    batch_size: int = 100
    max_retries: int = 3
    retry_delay: float = 1.0
    allowed_extensions: List[str] = field(
        default_factory=lambda: [".json", ".jsonl", ".csv", ".yaml", ".yml"]
    )


@dataclass
class ReplayConfig:
    default_speed: float = 1.0
    max_parallel: int = 10
    continue_on_error: bool = False
    event_extensions: List[str] = field(
        default_factory=lambda: [".jsonl", ".json", ".events"]
    )


@dataclass
class ValidationConfig:
    strict_mode: bool = False
    ignore_fields: List[str] = field(default_factory=list)
    custom_rules_path: Optional[Path] = None
    schema_extensions: List[str] = field(
        default_factory=lambda: [".json", ".schema"]
    )


@dataclass
class RedactionConfig:
    default_mask: str = "****"
    patterns: Dict[str, str] = field(default_factory=dict)
    preserved_fields: List[str] = field(default_factory=list)
    output_suffix: str = "_redacted"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="MERIDIAN_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "MeridianOps CLI"
    version: str = "0.1.0"

    workspace: Path = Field(
        default_factory=lambda: Path.cwd(),
        description="工作目录，所有相对路径都基于此目录",
    )

    log_level: LogLevel = LogLevel.INFO
    log_format: str = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    log_file: Optional[Path] = None

    output_format: OutputFormat = OutputFormat.TEXT
    color_output: bool = True

    batch_import: BatchImportConfig = field(default_factory=BatchImportConfig)
    replay: ReplayConfig = field(default_factory=ReplayConfig)
    validation: ValidationConfig = field(default_factory=ValidationConfig)
    redaction: RedactionConfig = field(default_factory=RedactionConfig)

    def resolve_path(self, path: str | Path) -> Path:
        path_obj = Path(path)
        if path_obj.is_absolute():
            return path_obj
        return self.workspace / path_obj

    @classmethod
    def find_config_file(cls) -> Optional[Path]:
        config_names = [
            "meridian.toml",
            ".meridian.toml",
            "meridian.yaml",
            ".meridian.yaml",
            "meridian.yml",
            ".meridian.yml",
        ]
        
        current = Path.cwd()
        while True:
            for name in config_names:
                config_path = current / name
                if config_path.exists():
                    return config_path
            
            parent = current.parent
            if parent == current:
                break
            current = parent
        
        return None

    @classmethod
    def from_file(cls, config_path: Path) -> "Settings":
        import tomllib
        import yaml
        
        suffix = config_path.suffix.lower()
        
        with open(config_path, "rb") as f:
            if suffix in [".toml"]:
                config_data = tomllib.load(f)
            elif suffix in [".yaml", ".yml"]:
                config_data = yaml.safe_load(f) or {}
            else:
                raise ValueError(f"不支持的配置文件格式: {suffix}")
        
        return cls.load_from_dict(config_data)
    
    @classmethod
    def load_from_dict(cls, data: Dict[str, Any]) -> "Settings":
        nested_configs = {
            "batch_import": BatchImportConfig,
            "replay": ReplayConfig,
            "validation": ValidationConfig,
            "redaction": RedactionConfig,
        }
        
        init_kwargs = {}
        
        for key, config_class in nested_configs.items():
            if key in data:
                config_data = data.pop(key)
                init_kwargs[key] = config_class(**config_data)
        
        if "workspace" in data and isinstance(data["workspace"], str):
            data["workspace"] = Path(data["workspace"])
        
        init_kwargs.update(data)
        return cls(**init_kwargs)


_settings: Optional[Settings] = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        config_file = Settings.find_config_file()
        if config_file:
            _settings = Settings.from_file(config_file)
        else:
            _settings = Settings()
    return _settings


def reload_settings() -> Settings:
    global _settings
    _settings = None
    return get_settings()
