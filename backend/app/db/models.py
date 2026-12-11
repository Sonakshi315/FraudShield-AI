"""SQLAlchemy ORM models for FraudShield AI."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(60), default="Senior Fraud Analyst", nullable=False)
    organization: Mapped[str] = mapped_column(String(120), default="FraudShield Risk Operations", nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    transaction_code: Mapped[str] = mapped_column(String(48), unique=True, index=True, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, default=utcnow, nullable=False)
    time_seconds: Mapped[float] = mapped_column(Float, nullable=False)
    amount: Mapped[float] = mapped_column(Float, index=True, nullable=False)

    # Exact PCA + Time + Amount features stored as JSON for full schema parity & SHAP recomputation
    features: Mapped[dict] = mapped_column(JSON, nullable=False)

    # Ground truth if available (e.g. from held-out ULB dataset or confirmed analyst review)
    actual_class: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)

    # Model output
    predicted_probability: Mapped[float] = mapped_column(Float, index=True, nullable=False)
    predicted_class: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    risk_category: Mapped[str] = mapped_column(String(24), index=True, nullable=False)  # Low | Medium | High | Critical
    prediction_status: Mapped[str] = mapped_column(
        String(32), index=True, default="Cleared", nullable=False
    )  # Cleared | Flagged | Under Review | Confirmed Fraud | False Positive

    source: Mapped[str] = mapped_column(String(32), default="dataset_eval", nullable=False)  # dataset_eval | simulator | api
    model_version: Mapped[str] = mapped_column(String(32), default="v2.4.0-ulb", nullable=False)
    reviewer_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    alerts: Mapped[list["Alert"]] = relationship("Alert", back_populates="transaction", cascade="all, delete-orphan")


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    alert_code: Mapped[str] = mapped_column(String(48), unique=True, index=True, nullable=False)
    transaction_id: Mapped[int] = mapped_column(ForeignKey("transactions.id", ondelete="CASCADE"), index=True, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), index=True, nullable=False)  # Medium | High
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    probability: Mapped[float] = mapped_column(Float, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="Open", index=True, nullable=False)  # Open | Acknowledged | Resolved
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)

    transaction: Mapped["Transaction"] = relationship("Transaction", back_populates="alerts")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    value: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
