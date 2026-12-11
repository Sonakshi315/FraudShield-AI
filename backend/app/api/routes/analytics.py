"""Fraud analytics and model evaluation workspace endpoints."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import Transaction, User
from app.db.session import get_db
from app.services.ml_service import ml_service

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/overview")
def get_analytics_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = ml_service.evaluation_report
    if not report:
        raise HTTPException(status_code=503, detail="Evaluation report not loaded.")

    eda = report.get("eda", {})
    models = report.get("models", [])
    champion = next((m for m in models if m.get("is_champion")), models[0] if models else None)

    # Also compute live database monitored risk distribution & prediction status counts
    txns = db.query(Transaction).all()
    status_counts: dict[str, int] = {}
    risk_counts = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    for t in txns:
        status_counts[t.prediction_status] = status_counts.get(t.prediction_status, 0) + 1
        if t.risk_category in risk_counts:
            risk_counts[t.risk_category] += 1

    return {
        "eda": eda,
        "champion": champion,
        "models": models,
        "global_shap_importance": report.get("global_shap_importance", [])[:15],
        "live_monitoring": {
            "total_records": len(txns),
            "status_breakdown": [{"status": k, "count": v} for k, v in status_counts.items()],
            "risk_breakdown": [{"tier": k, "count": v} for k, v in risk_counts.items()],
        },
    }
