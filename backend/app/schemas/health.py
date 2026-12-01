from datetime import datetime
from typing import Literal
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    environment: str
    timestamp: datetime


class ModuleReadiness(BaseModel):
    id: str
    name: str
    description: str
    state: Literal["ready", "standby"]


class SystemStatusResponse(BaseModel):
    status: Literal["operational"]
    service: str
    version: str
    environment: str
    uptime_seconds: float
    timestamp: datetime
    modules: list[ModuleReadiness]
