"""Alert management endpoints: filtering, read/unread toggles, and resolution."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.models import Alert, User
from app.db.session import get_db
from app.schemas.alert import AlertListResponse, AlertOut, AlertUpdateRequest

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


def _to_alert_out(alert: Alert) -> AlertOut:
    txn = alert.transaction
    return AlertOut(
        id=alert.id,
        alert_code=alert.alert_code,
        transaction_id=alert.transaction_id,
        transaction_code=txn.transaction_code if txn else f"TXN-{alert.transaction_id}",
        transaction_amount=txn.amount if txn else 0.0,
        transaction_timestamp=txn.timestamp if txn else alert.created_at,
        prediction_status=txn.prediction_status if txn else "Flagged",
        severity=alert.severity,
        title=alert.title,
        description=alert.description,
        probability=alert.probability,
        is_read=alert.is_read,
        status=alert.status,
        created_at=alert.created_at,
    )


@router.get("", response_model=AlertListResponse)
def list_alerts(
    severity: str | None = Query(default=None),
    read_filter: str | None = Query(default=None),  # all | unread | read
    status_filter: str | None = Query(default=None),  # All | Open | Acknowledged | Resolved
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    all_alerts = db.query(Alert).options(joinedload(Alert.transaction)).order_by(Alert.created_at.desc()).all()

    unread_count = sum(1 for a in all_alerts if not a.is_read)
    high_count = sum(1 for a in all_alerts if a.severity == "High")
    medium_count = sum(1 for a in all_alerts if a.severity == "Medium")

    filtered = all_alerts
    if severity and severity != "All":
        filtered = [a for a in filtered if a.severity == severity]
    if read_filter == "unread":
        filtered = [a for a in filtered if not a.is_read]
    elif read_filter == "read":
        filtered = [a for a in filtered if a.is_read]
    if status_filter and status_filter != "All":
        filtered = [a for a in filtered if a.status == status_filter]

    return AlertListResponse(
        items=[_to_alert_out(a) for a in filtered],
        total=len(filtered),
        unread_count=unread_count,
        high_count=high_count,
        medium_count=medium_count,
    )


@router.patch("/{alert_id}", response_model=AlertOut)
def update_alert(
    alert_id: int,
    payload: AlertUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alert = db.query(Alert).options(joinedload(Alert.transaction)).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")

    if payload.is_read is not None:
        alert.is_read = payload.is_read
    if payload.status is not None:
        alert.status = payload.status
        if payload.status in ("Acknowledged", "Resolved"):
            alert.is_read = True

    db.commit()
    db.refresh(alert)
    return _to_alert_out(alert)


@router.post("/mark-all-read")
def mark_all_alerts_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated = db.query(Alert).filter(Alert.is_read.is_(False)).update({"is_read": True})
    db.commit()
    return {"updated_count": updated}
