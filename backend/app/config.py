import os
from pathlib import Path
from typing import List, Union
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    """Application Settings for the ETL Data Processing Platform."""
    model_config = SettingsConfigDict(
        env_file=[str(PROJECT_ROOT / ".env"), ".env", "../.env"],
        env_file_encoding="utf-8",
        extra="ignore"
    )

    # Application
    PROJECT_NAME: str = "ETL Data Processing Platform"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    API_V1_PREFIX: str = "/api"

    # Server
    BACKEND_HOST: str = "127.0.0.1"
    BACKEND_PORT: int = 8000
    BACKEND_CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
    ]

    # File Upload constraints
    MAX_UPLOAD_SIZE_MB: int = 100
    ALLOWED_EXTENSIONS: List[str] = [".csv", ".xlsx"]

    # MySQL Configuration
    MYSQL_USER: str = Field(default="root")
    MYSQL_PASSWORD: str = Field(default="root")
    MYSQL_HOST: str = Field(default="127.0.0.1")
    MYSQL_PORT: int = Field(default=3306)
    MYSQL_DATABASE: str = Field(default="etl_platform")
    DATABASE_URL: str = Field(default="")

    # Local Storage Folders
    DATA_RAW_DIR: str = Field(default="data/raw")
    DATA_PROCESSED_DIR: str = Field(default="data/processed")
    DATA_REPORTS_DIR: str = Field(default="data/reports")
    DATA_QUARANTINE_DIR: str = Field(default="data/quarantine")

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            import json
            if v.startswith("[") and v.endswith("]"):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return ["http://localhost:5173", "http://localhost:3000"]

    def get_database_url(self) -> str:
        """Returns the assembled MySQL connection URL using PyMySQL."""
        if self.DATABASE_URL and self.DATABASE_URL.strip():
            url = self.DATABASE_URL.strip()
            # If standard mysql:// is provided, normalize to mysql+pymysql://
            if url.startswith("mysql://"):
                url = url.replace("mysql://", "mysql+pymysql://", 1)
            return url
        return (
            f"mysql+pymysql://{self.MYSQL_USER}:{self.MYSQL_PASSWORD}"
            f"@{self.MYSQL_HOST}:{self.MYSQL_PORT}/{self.MYSQL_DATABASE}?charset=utf8mb4"
        )

    def get_abs_path(self, relative_path: str) -> Path:
        """Resolves path relative to the project root directory."""
        p = Path(relative_path)
        if p.is_absolute():
            return p
        return (PROJECT_ROOT / relative_path).resolve()

    @property
    def raw_dir(self) -> Path:
        p = self.get_abs_path(self.DATA_RAW_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def processed_dir(self) -> Path:
        p = self.get_abs_path(self.DATA_PROCESSED_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def reports_dir(self) -> Path:
        p = self.get_abs_path(self.DATA_REPORTS_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def quarantine_dir(self) -> Path:
        p = self.get_abs_path(self.DATA_QUARANTINE_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()
