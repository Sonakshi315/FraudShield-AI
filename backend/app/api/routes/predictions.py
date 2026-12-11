"""Real-time fraud prediction simulator and held-out sample presets."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import Transaction, User
from app.db.session import get_db
from app.schemas.transaction import (
    SimulatePredictionRequest,
    SimulatePredictionResponse,
    SimulatorSamplePreset,
    TransactionFeatures,
    TransactionOut,
)
from app.services.ml_service import ml_service
from app.services.transaction_service import get_thresholds, maybe_create_alert_for_transaction

router = APIRouter(prefix="/api/predictions", tags=["Predictions"])


@router.get("/samples", response_model=list[SimulatorSamplePreset])
def get_simulator_samples(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return representative real held-out test transactions for the Simulator."""
    low_txn = (
        db.query(Transaction)
        .filter(Transaction.actual_class == 0, Transaction.predicted_probability < 0.05)
        .order_by(Transaction.amount.desc())
        .first()
    )
    medium_txn = (
        db.query(Transaction)
        .filter(Transaction.predicted_probability >= 0.35, Transaction.predicted_probability < 0.70)
        .order_by(Transaction.predicted_probability.desc())
        .first()
    )
    high_txn = (
        db.query(Transaction)
        .filter(Transaction.actual_class == 1, Transaction.predicted_probability >= 0.85)
        .order_by(Transaction.amount.desc())
        .first()
    )

    samples: list[SimulatorSamplePreset] = []
    if low_txn:
        samples.append(
            SimulatorSamplePreset(
                id="sample-low-risk",
                label="Held-Out Legitimate Profile",
                description=f"Verified non-fraud test record (${low_txn.amount:,.2f}) with normal PCA velocity components.",
                dataset_actual_class=0,
                expected_risk_tier=low_txn.risk_category,
                features=TransactionFeatures(**low_txn.features),
            )
        )
    if medium_txn:
        samples.append(
            SimulatorSamplePreset(
                id="sample-borderline",
                label="Held-Out Borderline Anomaly",
                description=f"Ambiguous held-out record (${medium_txn.amount:,.2f}) exhibiting moderate PCA divergence.",
                dataset_actual_class=medium_txn.actual_class or 0,
                expected_risk_tier=medium_txn.risk_category,
                features=TransactionFeatures(**medium_txn.features),
            )
        )
    if high_txn:
        samples.append(
            SimulatorSamplePreset(
                id="sample-high-fraud",
                label="Held-Out Confirmed Fraud Pattern",
                description=f"Held-out fraudulent transaction (${high_txn.amount:,.2f}) with strong V14/V17 anomaly signals.",
                dataset_actual_class=1,
                expected_risk_tier=high_txn.risk_category,
                features=TransactionFeatures(**high_txn.features),
            )
        )
    return samples


@router.post("/simulate", response_model=SimulatePredictionResponse)
def simulate_prediction(
    payload: SimulatePredictionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not ml_service.loaded:
        raise HTTPException(status_code=503, detail="ML model is not loaded on the server.")

    med_thr, high_thr, crit_thr = get_thresholds(db)
    feat_dict = payload.features.model_dump()
    result = ml_service.predict_and_explain(feat_dict, med_thr, high_thr, crit_thr)

    prob = result["predicted_probability"]
    pred_cls = result["predicted_class"]
    risk_cat = result["risk_category"]

    created_txn: Transaction | None = None
    alert_created = False

    if payload.persist:
        pred_status = (
            "Flagged"
            if risk_cat in ("High", "Critical")
            else "Under Review"
            if risk_cat == "Medium"
            else "Cleared"
        )
        created_txn = Transaction(
            transaction_code=f"TXN-SIM-{uuid.uuid4().hex[:8].upper()}",
            timestamp=datetime.now(timezone.utc),
            time_seconds=float(feat_dict["Time"]),
            amount=round(float(feat_dict["Amount"]), 2),
            features=feat_dict,
            actual_class=None,  # Explicitly unknown — prediction is NOT confirmed fraud
            predicted_probability=prob,
            predicted_class=pred_cls,
            risk_category=risk_cat,
            prediction_status=pred_status,
            source="simulator",
            model_version=ml_service.model_version,
            reviewer_notes=payload.notes.strip() if payload.notes else None,
        )
        db.add(created_txn)
        db.flush()

        alert = maybe_create_alert_for_transaction(db, created_txn, med_thr, high_thr)
        alert_created = alert is not None
        db.commit()
        db.refresh(created_txn)

    classification_label = (
        "Predicted High-Risk Anomaly (Requires Investigation)"
        if prob >= high_thr
        else "Predicted Moderate Risk (Queue for Secondary Review)"
        if prob >= med_thr
        else "Predicted Legitimate Behavior"
    )

    return SimulatePredictionResponse(
        transaction=TransactionOut.model_validate(created_txn) if created_txn else None,
        predicted_probability=prob,
        predicted_class=pred_cls,
        risk_category=risk_cat,
        classification_label=classification_label,
        prediction_disclaimer=(
            "Model risk score only — not confirmed fraud. Fraud confirmation requires human analyst adjudication or issuer chargeback verification."
        ),
        decision_threshold=0.5,
        alert_created=alert_created,
        explanation=result["explanation"],
    )
