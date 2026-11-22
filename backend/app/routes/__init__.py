from app.routes.datasets import router as datasets_router
from app.routes.pipelines import router as pipelines_router
from app.routes.execution import router as execution_router
from app.routes.reports import router as reports_router

__all__ = [
    "datasets_router",
    "pipelines_router",
    "execution_router",
    "reports_router",
]
