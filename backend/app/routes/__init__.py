from app.routes.datasets import router as datasets_router
from app.routes.pipelines import router as pipelines_router
from app.routes.execution import router as execution_router
from app.routes.reports import router as reports_router
from app.routes.profiling import router as profiling_router
from app.routes.quality_rules import router as quality_rules_router
from app.routes.quality_insights import router as quality_insights_router

__all__ = [
    "datasets_router",
    "pipelines_router",
    "execution_router",
    "reports_router",
    "profiling_router",
    "quality_rules_router",
    "quality_insights_router",
]
