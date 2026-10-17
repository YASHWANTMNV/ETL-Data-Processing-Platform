import json
from typing import List, Union
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Application Settings loaded from environment variables or .env file.
    Ensures safe defaults and clear validation.
    """
    model_config = SettingsConfigDict(
        env_file=".env",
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

    # Database (MySQL)
    MYSQL_HOST: str = "localhost"
    MYSQL_PORT: int = 3306
    MYSQL_DATABASE: str = "pipeline_warehouse"
    MYSQL_USER: str = "pipeline_user"
    MYSQL_PASSWORD: str = "pipeline_secure_password_replace_in_prod"
    DATABASE_URL: str = "mysql+pymysql://pipeline_user:pipeline_secure_password_replace_in_prod@localhost:3306/pipeline_warehouse"

    # Cloud Storage (Supabase)
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_BUCKET_RAW: str = "raw-datasets"
    SUPABASE_BUCKET_PROCESSED: str = "processed-datasets"
    SUPABASE_BUCKET_REJECTED: str = "rejected-datasets"

    # Apache Airflow
    AIRFLOW_API_URL: str = "http://localhost:8080/api/v1"
    AIRFLOW_USER: str = "admin"
    AIRFLOW_PASSWORD: str = "admin_password"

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

    @property
    def is_supabase_configured(self) -> bool:
        """Returns True if valid-looking Supabase credentials are provided."""
        return bool(
            self.SUPABASE_URL 
            and self.SUPABASE_SERVICE_ROLE_KEY 
            and not self.SUPABASE_URL.startswith("https://your-project-id")
            and not self.SUPABASE_SERVICE_ROLE_KEY.startswith("your-supabase")
        )


settings = Settings()
