"""Pydantic schemas for transactions, predictions, and explainability."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class TransactionFeatures(BaseModel):
    Time: float = Field(..., ge=0.0, description="Seconds elapsed since first transaction in window")
    Amount: float = Field(..., ge=0.0, description="Transaction amount in USD")
    V1: float = 0.0
    V2: float = 0.0
    V3: float = 0.0
    V4: float = 0.0
    V5: float = 0.0
    V6: float = 0.0
    V7: float = 0.0
    V8: float = 0.0
    V9: float = 0.0
    V10: float = 0.0
    V11: float = 0.0
    V12: float = 0.0
    V13: float = 0.0
    V14: float = 0.0
    V15: float = 0.0
    V16: float = 0.0
    V17: float = 0.0
    V18: float = 0.0
    V19: float = 0.0
    V20: float = 0.0
    V21: float = 0.0
    V22: float = 0.0
    V23: float = 0.0
    V24: float = 0.0
    V25: float = 0.0
    V26: float = 0.0
    V27: float = 0.0
    V28: float = 0.0


class ShapContribution(BaseModel):
    feature: str
    feature_value: float
    shap_value: float
    direction: Literal["increases_risk", "reduces_risk"]
    magnitude_pct: float
    analyst_note: str


class ShapExplanationResponse(BaseModel):
    base_value: float
    prediction_probability: float
    risk_category: str
    model_name: str
    model_version: str
    summary_text: str
    top_positive_drivers: list[ShapContribution]
    top_negative_drivers: list[ShapContribution]
    all_contributions: list[ShapContribution]


class TransactionOut(BaseModel):
    id: int
    transaction_code: str
    timestamp: datetime
    time_seconds: float
    amount: float
    actual_class: int | None
    predicted_probability: float
    predicted_class: int
    risk_category: str
    prediction_status: str
    source: str
    model_version: str
    reviewer_notes: str | None = None
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None

    model_config = {"from_attributes": True}


class TransactionDetailOut(TransactionOut):
    features: dict[str, float]
    explanation: ShapExplanationResponse | None = None


class TransactionListResponse(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class TransactionReviewRequest(BaseModel):
    prediction_status: Literal["Cleared", "Flagged", "Under Review", "Confirmed Fraud", "False Positive"]
    reviewer_notes: str | None = Field(default=None, max_length=1000)


class SimulatePredictionRequest(BaseModel):
    features: TransactionFeatures
    persist: bool = True
    notes: str | None = Field(default=None, max_length=500)


class SimulatePredictionResponse(BaseModel):
    transaction: TransactionOut | None = None
    predicted_probability: float
    predicted_class: int
    risk_category: str
    classification_label: str
    prediction_disclaimer: str
    decision_threshold: float
    alert_created: bool
    explanation: ShapExplanationResponse


class SimulatorSamplePreset(BaseModel):
    id: str
    label: str
    description: str
    dataset_actual_class: int
    expected_risk_tier: str
    features: TransactionFeatures
