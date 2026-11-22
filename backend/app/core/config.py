import json
import urllib.parse
from pathlib import Path
from typing import List, Optional, Union
from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Application Settings loaded from environment variables or .env file.
    Searches both current directory and parent directory (.env, ../.env).

    Database URL priority:
      1. DATABASE_URL (explicit, fully-formed)
      2. SUPABASE_DB_URL (fully-formed alternative)
      3. Assembled from DB_USER / DB_PASSWORD / DB_HOST / DB_PORT / DB_NAME
    """
    model_config = SettingsConfigDict(
        env_file=[".env", "../.env"],
        env_file_encoding="utf-8",
        extra="ignore"
    )

    # Application
    PROJECT_NAME: str = "Universal Data Pipeline Orchestration Platform"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    API_V1_PREFIX: str = "/api"

    # Server
    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8000
    BACKEND_CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
    ]

    # File Upload limits
    MAX_UPLOAD_SIZE_MB: int = 100
    ALLOWED_EXTENSIONS: List[str] = [".csv"]

    # ── Individual DB component env vars (Supabase direct-host connection) ──
    DB_USER: str = Field(default="postgres")
    DB_PASSWORD: str = Field(default="")
    DB_HOST: str = Field(default="")
    DB_PORT: int = Field(default=5432)
    DB_NAME: str = Field(default="postgres")

    # ── Fully-formed URL alternatives (take priority when both are set) ──
    SUPABASE_DB_URL: str = Field(default="")
    DATABASE_URL: str = Field(default="")
    DATABASE_POOL_SIZE: int = 10
    DATABASE_MAX_OVERFLOW: int = 5

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            if v.startswith("[") and v.endswith("]"):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return ["http://localhost:5173", "http://localhost:3000"]

    @model_validator(mode="after")
    def resolve_database_url(self) -> "Settings":
        """
        Resolves the final DATABASE_URL by priority:
          1. Explicit DATABASE_URL (if it looks like a valid postgres URL)
          2. SUPABASE_DB_URL (if set)
          3. Assembled from DB_USER / DB_PASSWORD / DB_HOST / DB_PORT / DB_NAME
        Password special characters are percent-encoded in the assembled URL.
        """
        def _is_valid_pg_url(url: str) -> bool:
            return bool(
                url
                and ("postgresql" in url or "postgres" in url)
                and "[YOUR-PASSWORD]" not in url
                and "your-db-password" not in url
                and "[PROJECT_REF]" not in url
                and "your-project-ref" not in url
            )

        # Priority 1 – explicit DATABASE_URL
        if _is_valid_pg_url(self.DATABASE_URL):
            return self

        # Priority 2 – SUPABASE_DB_URL
        if _is_valid_pg_url(self.SUPABASE_DB_URL):
            self.DATABASE_URL = self.SUPABASE_DB_URL
            return self

        # Priority 3 – assemble from components
        if self.DB_HOST and self.DB_PASSWORD:
            encoded_pw = urllib.parse.quote_plus(self.DB_PASSWORD)
            assembled = (
                f"postgresql+psycopg2://{self.DB_USER}:{encoded_pw}"
                f"@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}?sslmode=require"
            )
            self.DATABASE_URL = assembled
            if not self.SUPABASE_DB_URL:
                self.SUPABASE_DB_URL = assembled

        return self

    # Cloud Storage (Supabase)
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_BUCKET_RAW: str = "raw-datasets"
    SUPABASE_BUCKET_PROCESSED: str = "processed-datasets"
    SUPABASE_BUCKET_REJECTED: str = "rejected-datasets"

    # Python ETL Worker Configuration
    ETL_WORKER_POLL_INTERVAL: float = 2.0
    ETL_MAX_RETRIES: int = 3
    ETL_WORKER_CONCURRENCY: int = 2

    @property
    def is_supabase_configured(self) -> bool:
        """Returns True if valid Supabase storage credentials are provided."""
        return bool(
            self.SUPABASE_URL
            and self.SUPABASE_SERVICE_ROLE_KEY
            and not self.SUPABASE_URL.startswith("https://your-project-id")
            and not self.SUPABASE_SERVICE_ROLE_KEY.startswith("your_")
            and (
                self.SUPABASE_SERVICE_ROLE_KEY.startswith("sb_secret_")
                or self.SUPABASE_SERVICE_ROLE_KEY.startswith("eyJ")
            )
        )

    @property
    def is_supabase_db_configured(self) -> bool:
        """Returns True if a live Supabase PostgreSQL connection string is configured."""
        url = self.DATABASE_URL
        return bool(
            url
            and ("postgresql" in url or "postgres" in url)
            and "[YOUR-PASSWORD]" not in url
            and "your-db-password" not in url
            and "[PROJECT_REF]" not in url
        )


settings = Settings()


def validate_required_settings() -> None:
    """
    Validates required environment configuration on application startup.
    Logs clear diagnostic guidance when database or storage credentials need user configuration.
    """
    from app.core.logging import logger

    if not settings.is_supabase_db_configured:
        logger.warning(
            "DATABASE_URL / SUPABASE_DB_URL is not configured with a live PostgreSQL connection. "
            "Please update the database credentials in your .env file for Supabase PostgreSQL. "
            "Set either DATABASE_URL directly, or set DB_HOST + DB_PASSWORD + DB_USER + DB_PORT + DB_NAME."
        )

    if not settings.is_supabase_configured:
        logger.warning(
            "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY awaiting full configuration in .env file."
        )
