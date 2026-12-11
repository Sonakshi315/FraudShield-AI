"""Application configuration using Pydantic Settings."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    APP_NAME: str = "FraudShield AI"
    APP_VERSION: str = "2.4.0"
    ENVIRONMENT: str = "development"

    # Defaults to local SQLite for zero-friction local dev; override with PostgreSQL URI in .env / Docker Compose
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'fraudshield.db').as_posix()}"

    JWT_SECRET_KEY: str = "fraudshield-dev-secret-change-in-production-9f8a7c6b"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # Default fraud probability thresholds
    MEDIUM_RISK_THRESHOLD: float = 0.35
    HIGH_RISK_THRESHOLD: float = 0.70
    CRITICAL_RISK_THRESHOLD: float = 0.90

    ARTIFACTS_DIR: Path = BASE_DIR / "artifacts"

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
