"""System settings and risk threshold endpoints."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import SystemSetting, User
from app.db.session import get_database_dialect, get_db
from app.schemas.alert import RiskThresholdsOut, RiskThresholdsUpdateRequest
from app.services.ml_service import ml_service
from app.services.transaction_service import get_thresholds

router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("/thresholds", response_model=RiskThresholdsOut)
def get_risk_thresholds(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    med, high, crit = get_thresholds(db)
    return RiskThresholdsOut(
        medium_risk_threshold=med,
        high_risk_threshold=high,
        critical_risk_threshold=crit,
        database_dialect=get_database_dialect(),
        model_version=ml_service.model_version,
        model_name=ml_service.model_name,
        model_loaded=ml_service.loaded,
    )


@router.put("/thresholds", response_model=RiskThresholdsOut)
def update_risk_thresholds(
    payload: RiskThresholdsUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not (payload.medium_risk_threshold < payload.high_risk_threshold < payload.critical_risk_threshold):
        raise HTTPException(
            status_code=400,
            detail="Thresholds must strictly increase: Medium < High < Critical.",
        )

    updates = {
        "medium_risk_threshold": str(round(payload.medium_risk_threshold, 3)),
        "high_risk_threshold": str(round(payload.high_risk_threshold, 3)),
        "critical_risk_threshold": str(round(payload.critical_risk_threshold, 3)),
    }
    for key, val in updates.items():
        row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if row:
            row.value = val
        else:
            db.add(SystemSetting(key=key, value=val))
    db.commit()

    return RiskThresholdsOut(
        medium_risk_threshold=float(updates["medium_risk_threshold"]),
        high_risk_threshold=float(updates["high_risk_threshold"]),
        critical_risk_threshold=float(updates["critical_risk_threshold"]),
        database_dialect=get_database_dialect(),
        model_version=ml_service.model_version,
        model_name=ml_service.model_name,
        model_loaded=ml_service.loaded,
    )
