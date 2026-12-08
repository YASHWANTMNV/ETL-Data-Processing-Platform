import sys
from pathlib import Path
from contextlib import asynccontextmanager

# Ensure backend directory is in sys.path
backend_dir = str(Path(__file__).resolve().parent.parent)
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import init_db, check_db_connection
from app.routes import (
    datasets_router,
    pipelines_router,
    execution_router,
    reports_router,
    profiling_router,
    quality_rules_router,
    quality_insights_router,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure tables exist and seed pipelines
    import logging
    logger = logging.getLogger("etl_platform")
    try:
        init_db()
        logger.info("MySQL database initialized successfully on %s:%s", settings.MYSQL_HOST, settings.MYSQL_PORT)
    except Exception as e:
        logger.warning("Database startup initialization note: %s", e)
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Simple, Reliable, Local MySQL-based ETL Data Processing Platform.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    import logging
    logging.getLogger("etl_platform").error("Unhandled exception: %s", exc, exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error: {str(exc)}"}
    )


# Mount REST API Routers under /api
app.include_router(datasets_router, prefix=settings.API_V1_PREFIX)
app.include_router(pipelines_router, prefix=settings.API_V1_PREFIX)
app.include_router(execution_router, prefix=settings.API_V1_PREFIX)
app.include_router(reports_router, prefix=settings.API_V1_PREFIX)
app.include_router(profiling_router, prefix=settings.API_V1_PREFIX)
app.include_router(quality_rules_router, prefix=settings.API_V1_PREFIX)
app.include_router(quality_insights_router, prefix=settings.API_V1_PREFIX)


@app.get("/api/health", tags=["Health"])
def health_check():
    """Health check for backend server, database connection, and local storage directories."""
    db_connected = check_db_connection()
    raw_ok = settings.raw_dir.exists()
    processed_ok = settings.processed_dir.exists()
    reports_ok = settings.reports_dir.exists()
    quarantine_ok = settings.quarantine_dir.exists()

    storage_ok = raw_ok and processed_ok and reports_ok and quarantine_ok
    status_str = "healthy" if (db_connected and storage_ok) else "degraded"

    return {
        "status": status_str,
        "service": settings.PROJECT_NAME,
        "environment": settings.ENVIRONMENT,
        "database": {
            "connected": db_connected,
            "engine": "MySQL / PyMySQL (with local fallback if unconfigured)"
        },
        "storage": {
            "status": "ready" if storage_ok else "missing_directories",
            "raw_dir": str(settings.raw_dir),
            "processed_dir": str(settings.processed_dir),
            "reports_dir": str(settings.reports_dir),
            "quarantine_dir": str(settings.quarantine_dir),
        }
    }


@app.get("/")
def root():
    return {
        "service": settings.PROJECT_NAME,
        "version": "1.0.0",
        "documentation": "/docs",
        "health": f"{settings.API_V1_PREFIX}/health",
        "endpoints": {
            "datasets": f"{settings.API_V1_PREFIX}/datasets",
            "pipelines": f"{settings.API_V1_PREFIX}/pipelines",
            "runs": f"{settings.API_V1_PREFIX}/runs",
            "reports": f"{settings.API_V1_PREFIX}/reports",
        }
    }
