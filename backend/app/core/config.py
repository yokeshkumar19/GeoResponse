from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    app_name: str = "GeoResponse API"
    app_version: str = "0.1.0"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    upload_dir: Path = BACKEND_ROOT / "uploads"
    annotated_dir: Path = BACKEND_ROOT / "uploads" / "annotated"
    change_detection_dir: Path = BACKEND_ROOT / "uploads" / "change_detection"
    yolo_model_name: str = "yolov8n.pt"
    yolo_default_confidence: float = 0.25
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    cors_origin_regex: str | None = r"^https://[a-zA-Z0-9-]+\.vercel\.app$"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
