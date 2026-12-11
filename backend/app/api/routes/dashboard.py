"""Executive dashboard metrics and monitoring summaries."""

from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import Alert, Transaction, User
from app.db.session import get_db
from app.services.ml_service import ml_service

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/summary")
def get_dashboard_summary(
    hours: int = Query(default=48, ge=6, le=168),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    all_txns = db.query(Transaction).order_by(Transaction.timestamp.asc()).all()
    total_txns = len(all_txns)

    flagged_txns = [
        t for t in all_txns
        if t.predicted_class == 1 or t.risk_category in ("High", "Critical") or t.prediction_status in ("Flagged", "Confirmed Fraud")
    ]
    fraud_identified = len(flagged_txns)
    detection_rate = round((fraud_identified / total_txns * 100.0) if total_txns > 0 else 0.0, 2)
    flagged_value = round(sum(t.amount for t in flagged_txns), 2)
    total_volume = round(sum(t.amount for t in all_txns), 2)

    # Risk distribution across tiers
    tier_counts = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    tier_amounts = {"Low": 0.0, "Medium": 0.0, "High": 0.0, "Critical": 0.0}
    for t in all_txns:
        tier = t.risk_category if t.risk_category in tier_counts else "Low"
        tier_counts[tier] += 1
        tier_amounts[tier] += t.amount

    risk_distribution = [
        {
            "tier": tier,
            "count": tier_counts[tier],
            "percentage": round((tier_counts[tier] / total_txns * 100.0) if total_txns else 0.0, 2),
            "volume": round(tier_amounts[tier], 2),
        }
        for tier in ("Low", "Medium", "High", "Critical")
    ]

    # Time-series volume & fraud trends bucketed by 2-hour windows across monitored feed
    buckets: dict[str, dict] = defaultdict(
        lambda: {"label": "", "total_count": 0, "flagged_count": 0, "volume": 0.0, "flagged_volume": 0.0}
    )
    if all_txns:
        latest_ts = max(t.timestamp for t in all_txns)
        cutoff = latest_ts - timedelta(hours=hours)
        window_txns = [t for t in all_txns if t.timestamp >= cutoff]
        for t in window_txns:
            # 2-hour bucket key
            bucket_dt = t.timestamp.replace(minute=0, second=0, microsecond=0)
            bucket_hour = (bucket_dt.hour // 2) * 2
            bucket_dt = bucket_dt.replace(hour=bucket_hour)
            key = bucket_dt.isoformat()
            buckets[key]["label"] = bucket_dt.strftime("%m/%d %H:00")
            buckets[key]["total_count"] += 1
            buckets[key]["volume"] += t.amount
            if t.predicted_class == 1 or t.risk_category in ("High", "Critical"):
                buckets[key]["flagged_count"] += 1
                buckets[key]["flagged_volume"] += t.amount

    volume_series = []
    for k in sorted(buckets.keys()):
        b = buckets[k]
        total_c = b["total_count"]
        flagged_c = b["flagged_count"]
        volume_series.append(
            {
                "timestamp": k,
                "label": b["label"],
                "total_transactions": total_c,
                "flagged_transactions": flagged_c,
                "fraud_rate_pct": round((flagged_c / total_c * 100.0) if total_c else 0.0, 2),
                "volume": round(b["volume"], 2),
                "flagged_volume": round(b["flagged_volume"], 2),
            }
        )

    # Recent suspicious transactions (top 8 by timestamp among Medium/High/Critical)
    suspicious = (
        db.query(Transaction)
        .filter(Transaction.risk_category.in_(["Medium", "High", "Critical"]))
        .order_by(Transaction.timestamp.desc())
        .limit(8)
        .all()
    )
    recent_suspicious = [
        {
            "id": t.id,
            "transaction_code": t.transaction_code,
            "timestamp": t.timestamp.isoformat(),
            "amount": t.amount,
            "predicted_probability": t.predicted_probability,
            "risk_category": t.risk_category,
            "prediction_status": t.prediction_status,
            "actual_class": t.actual_class,
            "source": t.source,
        }
        for t in suspicious
    ]

    unread_alerts = db.query(func.count(Alert.id)).filter(Alert.is_read.is_(False)).scalar() or 0
    open_high_alerts = (
        db.query(func.count(Alert.id))
        .filter(Alert.severity == "High", Alert.status == "Open")
        .scalar()
        or 0
    )

    # Include dataset & champion summary from evaluation report
    eval_report = ml_service.evaluation_report or {}
    dataset_rows = eval_report.get("eda", {}).get("clean_row_count", 0)
    champion_metrics = next(
        (m for m in eval_report.get("models", []) if m.get("is_champion")),
        None,
    )

    return {
        "kpis": {
            "total_transactions": total_txns,
            "dataset_baseline_transactions": dataset_rows,
            "fraudulent_identified": fraud_identified,
            "fraud_detection_rate_pct": detection_rate,
            "flagged_transaction_value": flagged_value,
            "total_monitored_volume": total_volume,
            "unread_alerts": unread_alerts,
            "open_high_alerts": open_high_alerts,
        },
        "risk_distribution": risk_distribution,
        "volume_series": volume_series,
        "recent_suspicious": recent_suspicious,
        "model_status": {
            "loaded": ml_service.loaded,
            "model_name": ml_service.model_name,
            "model_version": ml_service.model_version,
            "pr_auc": champion_metrics.get("pr_auc") if champion_metrics else None,
            "roc_auc": champion_metrics.get("roc_auc") if champion_metrics else None,
            "f1_score": champion_metrics.get("f1_score") if champion_metrics else None,
        },
    }
