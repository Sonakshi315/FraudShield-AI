"""Model performance, pipeline audit, and comparison endpoints."""

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_current_user
from app.db.models import User
from app.services.ml_service import ml_service

router = APIRouter(prefix="/api/models", tags=["Models"])


@router.get("/performance")
def get_model_performance(current_user: User = Depends(get_current_user)):
    report = ml_service.evaluation_report
    if not report:
        raise HTTPException(status_code=503, detail="ML evaluation report not loaded.")

    return {
        "model_version": report.get("model_version"),
        "trained_at": report.get("trained_at"),
        "champion_key": report.get("champion_key"),
        "champion_name": report.get("champion_name"),
        "feature_columns": report.get("feature_columns", []),
        "split_summary": report.get("split_summary", {}),
        "eda_summary": {
            "raw_row_count": report.get("eda", {}).get("raw_row_count"),
            "duplicate_rows_removed": report.get("eda", {}).get("duplicate_rows_removed"),
            "clean_row_count": report.get("eda", {}).get("clean_row_count"),
            "total_missing_values": report.get("eda", {}).get("total_missing_values"),
            "class_distribution": report.get("eda", {}).get("class_distribution"),
        },
        "models": report.get("models", []),
    }
