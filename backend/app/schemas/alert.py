"""Pydantic schemas for alerts and system settings."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class AlertOut(BaseModel):
    id: int
    alert_code: str
    transaction_id: int
    transaction_code: str
    transaction_amount: float
    transaction_timestamp: datetime
    prediction_status: str
    severity: str
    title: str
    description: str
    probability: float
    is_read: bool
    status: str
    created_at: datetime


class AlertListResponse(BaseModel):
    items: list[AlertOut]
    total: int
    unread_count: int
    high_count: int
    medium_count: int


class AlertUpdateRequest(BaseModel):
    is_read: bool | None = None
    status: Literal["Open", "Acknowledged", "Resolved"] | None = None


class RiskThresholdsOut(BaseModel):
    medium_risk_threshold: float
    high_risk_threshold: float
    critical_risk_threshold: float
    database_dialect: str
    model_version: str
    model_name: str
    model_loaded: bool


class RiskThresholdsUpdateRequest(BaseModel):
    medium_risk_threshold: float = Field(..., ge=0.1, le=0.6)
    high_risk_threshold: float = Field(..., ge=0.4, le=0.9)
    critical_risk_threshold: float = Field(..., ge=0.75, le=0.99)
