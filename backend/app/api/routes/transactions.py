"""Transaction monitoring, search, filtering, detail, and review endpoints."""

import math
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import Alert, Transaction, User
from app.db.session import get_db
from app.schemas.transaction import (
    TransactionDetailOut,
    TransactionListResponse,
    TransactionOut,
    TransactionReviewRequest,
)
from app.services.ml_service import ml_service
from app.services.transaction_service import get_thresholds

router = APIRouter(prefix="/api/transactions", tags=["Transactions"])


@router.get("", response_model=TransactionListResponse)
def list_transactions(
    search: str | None = Query(default=None),
    risk_category: str | None = Query(default=None),
    prediction_status: str | None = Query(default=None),
    actual_class: int | None = Query(default=None),
    source: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    sort_by: str = Query(default="timestamp", pattern="^(timestamp|amount|predicted_probability|risk_category)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=5, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Transaction)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Transaction.transaction_code.ilike(term),
                Transaction.reviewer_notes.ilike(term),
                Transaction.prediction_status.ilike(term),
            )
        )
    if risk_category and risk_category != "All":
        query = query.filter(Transaction.risk_category == risk_category)
    if prediction_status and prediction_status != "All":
        query = query.filter(Transaction.prediction_status == prediction_status)
    if actual_class is not None:
        query = query.filter(Transaction.actual_class == actual_class)
    if source and source != "All":
        query = query.filter(Transaction.source == source)
    if date_from:
        query = query.filter(Transaction.timestamp >= date_from)
    if date_to:
        query = query.filter(Transaction.timestamp <= date_to)

    sort_col_map = {
        "timestamp": Transaction.timestamp,
        "amount": Transaction.amount,
        "predicted_probability": Transaction.predicted_probability,
        "risk_category": Transaction.risk_category,
    }
    sort_col = sort_col_map.get(sort_by, Transaction.timestamp)
    query = query.order_by(asc(sort_col) if sort_order == "asc" else desc(sort_col))

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size))
    offset = (page - 1) * page_size
    rows = query.offset(offset).limit(page_size).all()

    return TransactionListResponse(
        items=[TransactionOut.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/{transaction_id}", response_model=TransactionDetailOut)
def get_transaction_detail(
    transaction_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    txn = db.query(Transaction).filter(Transaction.id == transaction_id).first()
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    explanation = None
    if ml_service.loaded:
        med, high, crit = get_thresholds(db)
        scored = ml_service.predict_and_explain(txn.features, med, high, crit)
        explanation = scored["explanation"]

    data = TransactionOut.model_validate(txn).model_dump()
    data["features"] = txn.features
    data["explanation"] = explanation
    return TransactionDetailOut(**data)


@router.patch("/{transaction_id}/review", response_model=TransactionOut)
def review_transaction(
    transaction_id: int,
    payload: TransactionReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    txn = db.query(Transaction).filter(Transaction.id == transaction_id).first()
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    txn.prediction_status = payload.prediction_status
    if payload.reviewer_notes is not None:
        txn.reviewer_notes = payload.reviewer_notes.strip() or None
    txn.reviewed_by = current_user.full_name
    txn.reviewed_at = datetime.now(timezone.utc)

    # Update actual_class if analyst explicitly confirms fraud or false positive
    if payload.prediction_status == "Confirmed Fraud":
        txn.actual_class = 1
    elif payload.prediction_status == "False Positive":
        txn.actual_class = 0

    # Sync open alerts for this transaction when resolved/cleared
    if payload.prediction_status in ("Cleared", "Confirmed Fraud", "False Positive"):
        open_alerts = (
            db.query(Alert)
            .filter(Alert.transaction_id == txn.id, Alert.status != "Resolved")
            .all()
        )
        for alert in open_alerts:
            alert.status = "Resolved"
            alert.is_read = True

    db.commit()
    db.refresh(txn)
    return TransactionOut.model_validate(txn)
