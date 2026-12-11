"""Explainable AI (SHAP) endpoints for global importance and individual predictions."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import Transaction, User
from app.db.session import get_db
from app.services.ml_service import FEATURE_DESCRIPTIONS, ml_service
from app.services.transaction_service import get_thresholds

router = APIRouter(prefix="/api/explainability", tags=["Explainability"])


@router.get("/global")
def get_global_explainability(current_user: User = Depends(get_current_user)):
    report = ml_service.evaluation_report
    if not report:
        raise HTTPException(status_code=503, detail="ML evaluation report not loaded.")

    items = report.get("global_shap_importance", [])
    enriched = [
        {
            **item,
            "analyst_description": FEATURE_DESCRIPTIONS.get(
                item["feature"],
                f"PCA latent behavioral factor {item['feature']} from anonymized card feature space",
            ),
        }
        for item in items
    ]
    return {
        "model_name": report.get("champion_name"),
        "model_version": report.get("model_version"),
        "sample_scope": "Stratified held-out test set (all test fraud transactions + 400 legitimate baseline transactions)",
        "features": enriched,
    }


@router.get("/transactions/{transaction_id}")
def explain_specific_transaction(
    transaction_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not ml_service.loaded:
        raise HTTPException(status_code=503, detail="ML model not loaded.")

    txn = db.query(Transaction).filter(Transaction.id == transaction_id).first()
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    med, high, crit = get_thresholds(db)
    scored = ml_service.predict_and_explain(txn.features, med, high, crit)
    return {
        "transaction_id": txn.id,
        "transaction_code": txn.transaction_code,
        "amount": txn.amount,
        "timestamp": txn.timestamp.isoformat(),
        "actual_class": txn.actual_class,
        "prediction_status": txn.prediction_status,
        "explanation": scored["explanation"],
    }


@router.get("/candidates")
def list_explainability_candidates(
    limit: int = Query(default=25, ge=5, le=60),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return high-risk, medium-risk, and low-risk transactions for quick SHAP inspection."""
    high_rows = (
        db.query(Transaction)
        .filter(Transaction.risk_category.in_(["High", "Critical"]))
        .order_by(Transaction.predicted_probability.desc())
        .limit(limit // 2)
        .all()
    )
    med_rows = (
        db.query(Transaction)
        .filter(Transaction.risk_category == "Medium")
        .order_by(Transaction.predicted_probability.desc())
        .limit(max(4, limit // 4))
        .all()
    )
    low_rows = (
        db.query(Transaction)
        .filter(Transaction.risk_category == "Low")
        .order_by(Transaction.amount.desc())
        .limit(max(4, limit // 4))
        .all()
    )

    combined = high_rows + med_rows + low_rows
    return [
        {
            "id": t.id,
            "transaction_code": t.transaction_code,
            "amount": t.amount,
            "predicted_probability": t.predicted_probability,
            "risk_category": t.risk_category,
            "actual_class": t.actual_class,
            "prediction_status": t.prediction_status,
            "source": t.source,
        }
        for t in combined
    ]
