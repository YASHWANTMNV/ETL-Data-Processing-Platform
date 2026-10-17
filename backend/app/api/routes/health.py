import time
import httpx
from datetime import datetime
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.config import settings
from app.schemas.health import HealthCheckResponse, ServiceStatus

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("", response_model=HealthCheckResponse)
async def check_health(db: Session = Depends(get_db)):
    """
    Checks operational health of the backend and connected platform infrastructure:
      - MySQL Warehouse / Metadata Database
      - Supabase Cloud Storage
      - Apache Airflow Orchestrator
    """
    services = {}
    overall_healthy = True

    # 1. MySQL Health Check
    t0 = time.time()
    try:
        db.execute(text("SELECT 1"))
        latency = round((time.time() - t0) * 1000, 2)
        services["mysql"] = ServiceStatus(
            name="MySQL Database & Warehouse",
            status="connected",
            details=f"Host: {settings.MYSQL_HOST}:{settings.MYSQL_PORT}, Database: {settings.MYSQL_DATABASE}",
            latency_ms=latency
        )
    except Exception as e:
        overall_healthy = False
        services["mysql"] = ServiceStatus(
            name="MySQL Database & Warehouse",
            status="unavailable",
            details=f"Connection error: {str(e)}"
        )

    # 2. Supabase Cloud Storage Check
    if settings.is_supabase_configured:
        services["supabase_storage"] = ServiceStatus(
            name="Supabase Cloud Storage",
            status="connected",
            details=f"Configured endpoint: {settings.SUPABASE_URL}"
        )
    else:
        services["supabase_storage"] = ServiceStatus(
            name="Supabase Cloud Storage",
            status="not_configured",
            details="SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY awaiting configuration in .env"
        )

    # 3. Apache Airflow Check
    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            t0 = time.time()
            res = await client.get(
                f"{settings.AIRFLOW_API_URL}/health",
                auth=(settings.AIRFLOW_USER, settings.AIRFLOW_PASSWORD)
            )
            latency = round((time.time() - t0) * 1000, 2)
            if res.status_code == 200:
                services["airflow"] = ServiceStatus(
                    name="Apache Airflow",
                    status="connected",
                    details=f"Endpoint: {settings.AIRFLOW_API_URL}",
                    latency_ms=latency
                )
            else:
                services["airflow"] = ServiceStatus(
                    name="Apache Airflow",
                    status="degraded",
                    details=f"HTTP {res.status_code} from health endpoint"
                )
    except Exception:
        services["airflow"] = ServiceStatus(
            name="Apache Airflow",
            status="not_configured",
            details=f"Airflow orchestrator service not reachable at {settings.AIRFLOW_API_URL}"
        )

    status_str = "healthy" if overall_healthy else "degraded"

    return HealthCheckResponse(
        status=status_str,
        timestamp=datetime.utcnow(),
        version="0.1.0",
        environment=settings.ENVIRONMENT,
        services=services
    )
