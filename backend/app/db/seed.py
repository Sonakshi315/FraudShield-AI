"""Idempotent database seeding using real held-out evaluation transactions."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.models import Alert, SystemSetting, Transaction, User
from app.services.ml_service import FEATURE_DESCRIPTIONS, ml_service

FEATURE_COLUMNS = ["Time"] + [f"V{i}" for i in range(1, 29)] + ["Amount"]


def seed_database(db: Session) -> None:
    """Seed initial demo analyst account, default thresholds, and held-out evaluation transactions."""
    # 1. Seed default system thresholds
    defaults = {
        "medium_risk_threshold": str(settings.MEDIUM_RISK_THRESHOLD),
        "high_risk_threshold": str(settings.HIGH_RISK_THRESHOLD),
        "critical_risk_threshold": str(settings.CRITICAL_RISK_THRESHOLD),
    }
    for key, val in defaults.items():
        existing = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if not existing:
            db.add(SystemSetting(key=key, value=val))
    db.commit()

    # 2. Seed primary demo analyst user (clearly labeled on Login page for evaluators)
    demo_email = "analyst@fraudshield.ai"
    if not db.query(User).filter(User.email == demo_email).first():
        db.add(
            User(
                email=demo_email,
                full_name="Elena Vance",
                role="Senior Fraud Risk Analyst",
                organization="FraudShield Institutional Operations",
                hashed_password=hash_password("FraudShield2026!"),
                is_active=True,
            )
        )
        db.commit()

    # 3. Seed held-out test transactions if table is empty
    if db.query(Transaction).count() > 0:
        return

    sample_path = Path(settings.ARTIFACTS_DIR) / "heldout_eval_sample.csv"
    if not sample_path.exists():
        return

    df = pd.read_csv(sample_path)
    # Keep a responsive, balanced evaluation feed of ~480 held-out rows (all fraud cases + stratified legit)
    fraud_rows = df[df["ActualClass"] == 1]
    legit_rows = df[df["ActualClass"] == 0].head(380)
    seed_df = pd.concat([fraud_rows, legit_rows]).sort_values("Time").reset_index(drop=True)

    now = datetime.now(timezone.utc)
    max_time = float(seed_df["Time"].max()) if len(seed_df) else 172800.0
    model_ver = ml_service.model_version if ml_service.loaded else "v2.4.0-ulb"

    txns: list[Transaction] = []
    for idx, row in seed_df.iterrows():
        t_sec = float(row["Time"])
        amt = float(row["Amount"])
        actual_cls = int(row["ActualClass"])
        prob = float(row["PredictedProb"])
        pred_cls = int(prob >= 0.5)
        risk_cat = ml_service.classify_risk(
            prob,
            settings.MEDIUM_RISK_THRESHOLD,
            settings.HIGH_RISK_THRESHOLD,
            settings.CRITICAL_RISK_THRESHOLD,
        )

        # Map dataset Time (0..172800s) onto trailing 48 hours up to current UTC time
        offset_seconds = max(0.0, max_time - t_sec)
        ts = now - timedelta(seconds=offset_seconds)

        if prob >= settings.HIGH_RISK_THRESHOLD:
            pred_status = "Flagged"
        elif prob >= settings.MEDIUM_RISK_THRESHOLD:
            pred_status = "Under Review"
        else:
            pred_status = "Cleared"

        features = {col: round(float(row[col]), 6) for col in FEATURE_COLUMNS}
        txn = Transaction(
            transaction_code=f"TXN-EVAL-{100000 + idx}",
            timestamp=ts,
            time_seconds=t_sec,
            amount=round(amt, 2),
            features=features,
            actual_class=actual_cls,
            predicted_probability=round(prob, 6),
            predicted_class=pred_cls,
            risk_category=risk_cat,
            prediction_status=pred_status,
            source="dataset_eval",
            model_version=model_ver,
        )
        db.add(txn)
        txns.append(txn)

    db.flush()

    # Generate alerts for Medium/High/Critical evaluation transactions
    alert_idx = 0
    for txn in txns:
        if txn.predicted_probability < settings.MEDIUM_RISK_THRESHOLD:
            continue
        alert_idx += 1
        severity = "High" if txn.predicted_probability >= settings.HIGH_RISK_THRESHOLD else "Medium"
        is_older = (now - txn.timestamp) > timedelta(hours=18)
        db.add(
            Alert(
                alert_code=f"ALT-{20000 + alert_idx}",
                transaction_id=txn.id,
                severity=severity,
                title=(
                    f"High-Risk Pattern Detected ({txn.predicted_probability * 100:.1f}%)"
                    if severity == "High"
                    else f"Moderate Anomaly Flagged ({txn.predicted_probability * 100:.1f}%)"
                ),
                description=(
                    f"Held-out evaluation transaction {txn.transaction_code} (${txn.amount:,.2f}) "
                    f"scored {txn.predicted_probability * 100:.2f}% fraud probability ({txn.risk_category})."
                ),
                probability=txn.predicted_probability,
                is_read=bool(is_older and alert_idx % 2 == 0),
                status="Acknowledged" if (is_older and alert_idx % 3 == 0) else "Open",
                created_at=txn.timestamp + timedelta(seconds=2),
            )
        )

    db.commit()
