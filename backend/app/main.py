import sys
from pathlib import Path
from contextlib import asynccontextmanager

# Ensure project root is on sys.path for spark engine imports
project_root = str(Path(__file__).resolve().parent.parent.parent)
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.core.config import settings
from app.core.logging import setup_logging, logger
from app.api.routes import health_router, datasets_router, runs_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    setup_logging()
    logger.info(f"Starting {settings.PROJECT_NAME} in {settings.ENVIRONMENT} mode")
    from app.core.config import validate_required_settings
    validate_required_settings()
    try:
        import threading
        from app.services.storage_service import storage_service
        threading.Thread(target=storage_service.ensure_buckets_exist, daemon=True).start()
    except Exception as e:
        logger.debug(f"Storage initialization note: {e}")
    yield
    # Shutdown
    logger.info(f"Shutting down {settings.PROJECT_NAME}")


app = FastAPI(
    title=settings.PROJECT_NAME,
    description=(
        "Universal Data Pipeline Orchestration Platform - Generic dataset-agnostic "
        "Docker ETL architecture powered by Supabase PostgreSQL, Supabase Storage, "
        "and dedicated Python ETL background worker."
    ),
    version="0.1.0",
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

# Global Exception Handler
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    error_msg = str(exc)
    if "password authentication failed" in error_msg:
        return JSONResponse(
            status_code=503,
            content={
                "detail": (
                    "Supabase PostgreSQL authentication failed: Invalid database password. "
                    "Please verify or reset your database password in the Supabase Dashboard "
                    "(Project Settings -> Database -> Reset database password) and update your .env file."
                )
            }
        )
    if "ECIRCUITBREAKER" in error_msg:
        return JSONResponse(
            status_code=503,
            content={
                "detail": (
                    "Supabase connection pooler is temporarily rate-limiting connections due to repeated login attempts. "
                    "Please wait 2-3 minutes for the circuit breaker to cool down."
                )
            }
        )
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred. Check backend logs for details."}
    )

# Include API Routers under configured prefix (e.g. /api)
app.include_router(health_router, prefix=settings.API_V1_PREFIX)
app.include_router(datasets_router, prefix=settings.API_V1_PREFIX)
app.include_router(runs_router, prefix=settings.API_V1_PREFIX)


@app.get("/")
def root():
    return {
        "service": settings.PROJECT_NAME,
        "version": "0.1.0",
        "documentation": "/docs",
        "health_check": f"{settings.API_V1_PREFIX}/health",
        "datasets": f"{settings.API_V1_PREFIX}/datasets",
        "runs": f"{settings.API_V1_PREFIX}/runs"
    }
