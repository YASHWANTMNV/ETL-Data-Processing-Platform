from datetime import datetime
from typing import Dict, Any, Optional
from pydantic import BaseModel, Field


class ServiceStatus(BaseModel):
    name: str
    status: str = Field(..., description="connected, unavailable, not_configured, degraded")
    details: Optional[str] = None
    latency_ms: Optional[float] = None


class HealthCheckResponse(BaseModel):
    status: str = Field(..., description="healthy, degraded, unhealthy")
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    version: str = "0.1.0"
    environment: str
    services: Dict[str, ServiceStatus]
