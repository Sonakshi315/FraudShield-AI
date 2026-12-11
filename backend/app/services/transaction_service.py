"""Shared transaction scoring, persistence, and alert creation helpers."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import Alert, SystemSetting, Transaction


def get_thresholds(db: Session) -> tuple[float, float, float]:
    """Load risk classification thresholds from SystemSetting with config defaults."""
    rows = db.query(SystemSetting).all()
    mapping = {r.key: r.value for r in rows}
    med = float(mapping.get("medium_risk_threshold", settings.MEDIUM_RISK_THRESHOLD))
    high = float(mapping.get("high_risk_threshold", settings.HIGH_RISK_THRESHOLD))
    crit = float(mapping.get("critical_risk_threshold", settings.CRITICAL_RISK_THRESHOLD))
    return med, high, crit


def maybe_create_alert_for_transaction(
    db: Session,
    txn: Transaction,
    medium_thr: float,
    high_thr: float,
) -> Alert | None:
    """Create a Medium or High alert if a transaction crosses the configured probability threshold."""
    prob = txn.predicted_probability
    if prob < medium_thr:
        return None

    severity = "High" if prob >= high_thr else "Medium"
    title = (
        f"High-Risk Transaction Flagged ({prob * 100:.1f}%)"
        if severity == "High"
        else f"Medium-Risk Anomaly Detected ({prob * 100:.1f}%)"
    )
    description = (
        f"Transaction {txn.transaction_code} for ${txn.amount:,.2f} scored {prob * 100:.2f}% "
        f"({txn.risk_category} Risk) by {txn.model_version}. Requires analyst verification."
    )
    alert = Alert(
        alert_code=f"ALT-{uuid.uuid4().hex[:8].upper()}",
        transaction_id=txn.id,
        severity=severity,
        title=title,
        description=description,
        probability=prob,
        is_read=False,
        status="Open",
        created_at=datetime.now(timezone.utc),
    )
    db.add(alert)
    return alert
