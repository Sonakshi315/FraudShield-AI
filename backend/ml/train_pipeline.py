"""
FraudShield AI — Genuine Machine Learning Training & Evaluation Pipeline.

Pipeline stages:
1. Load ULB Credit Card Fraud Detection dataset (284,807 transactions, Time, V1-V28, Amount, Class).
2. Perform data cleaning & EDA: missing-value audit, duplicate analysis & deduplication prior to split.
3. Stratified train/test split (80/20) to guarantee zero data leakage.
4. Fit RobustScaler strictly on training data (Time & Amount), passing PCA V1-V28 through.
5. Apply SMOTE strictly inside training folds / training set (never on validation or test data).
6. Train & tune Logistic Regression, Random Forest, and XGBoost using Stratified K-Fold CV (PR-AUC).
7. Evaluate all models on untouched held-out test set (Precision, Recall, F1, ROC-AUC, PR-AUC, Confusion Matrix, Curves).
8. Select champion model objectively by held-out PR-AUC, compute real SHAP global importances, and serialize artifacts.
"""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as ImbPipeline
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.preprocessing import RobustScaler
from xgboost import XGBClassifier

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = BASE_DIR / "data" / "creditcard.csv"
ARTIFACTS_DIR = BASE_DIR / "artifacts"

FEATURE_COLUMNS = ["Time"] + [f"V{i}" for i in range(1, 29)] + ["Amount"]
SCALED_COLUMNS = ["Time", "Amount"]
PASSTHROUGH_COLUMNS = [f"V{i}" for i in range(1, 29)]
RANDOM_STATE = 42


def downsample_curve(x: np.ndarray, y: np.ndarray, max_points: int = 120) -> list[dict[str, float]]:
    """Uniformly downsample ROC / PR curve arrays for clean API serialization."""
    if len(x) <= max_points:
        indices = np.arange(len(x))
    else:
        indices = np.unique(np.linspace(0, len(x) - 1, max_points, dtype=int))
    return [{"x": round(float(x[i]), 5), "y": round(float(y[i]), 5)} for i in indices]


def build_preprocessor() -> ColumnTransformer:
    """Create ColumnTransformer scaling Time and Amount with RobustScaler while keeping V1-V28 order."""
    return ColumnTransformer(
        transformers=[
            ("robust_time_amt", RobustScaler(), SCALED_COLUMNS),
        ],
        remainder="passthrough",
        verbose_feature_names_out=False,
    )


def get_transformed_feature_names() -> list[str]:
    """ColumnTransformer puts transformed columns first, then remainder columns."""
    return SCALED_COLUMNS + PASSTHROUGH_COLUMNS


def compute_eda_stats(raw_df: pd.DataFrame, clean_df: pd.DataFrame, duplicate_count: int) -> dict[str, Any]:
    """Compute genuine exploratory data analysis metrics from the dataset."""
    missing_counts = {col: int(raw_df[col].isnull().sum()) for col in raw_df.columns}
    total_missing = int(sum(missing_counts.values()))

    fraud_df = clean_df[clean_df["Class"] == 1]
    legit_df = clean_df[clean_df["Class"] == 0]

    # Amount distribution bins
    bins = [0, 10, 50, 100, 250, 500, 1000, float("inf")]
    labels = ["$0-10", "$10-50", "$50-100", "$100-250", "$250-500", "$500-1k", "$1k+"]
    legit_bins = pd.cut(legit_df["Amount"], bins=bins, labels=labels, include_lowest=True).value_counts().reindex(labels, fill_value=0)
    fraud_bins = pd.cut(fraud_df["Amount"], bins=bins, labels=labels, include_lowest=True).value_counts().reindex(labels, fill_value=0)

    amount_distribution = [
        {
            "bucket": label,
            "legitimate_count": int(legit_bins[label]),
            "fraud_count": int(fraud_bins[label]),
            "legitimate_pct": round(float(legit_bins[label] / len(legit_df) * 100), 2),
            "fraud_pct": round(float(fraud_bins[label] / len(fraud_df) * 100), 2),
        }
        for label in labels
    ]

    # 48-hour timeline (Time is in seconds from first transaction, 0..172792)
    clean_hours = (clean_df["Time"] // 3600).astype(int)
    hourly_trends = []
    for hour in range(int(clean_hours.max()) + 1):
        mask = clean_hours == hour
        total_h = int(mask.sum())
        fraud_h = int(clean_df.loc[mask, "Class"].sum())
        vol_h = float(clean_df.loc[mask, "Amount"].sum())
        hourly_trends.append(
            {
                "hour": hour,
                "label": f"H{hour:02d}",
                "total_transactions": total_h,
                "fraud_transactions": fraud_h,
                "fraud_rate_pct": round((fraud_h / total_h * 100) if total_h > 0 else 0.0, 4),
                "total_volume": round(vol_h, 2),
            }
        )

    return {
        "raw_row_count": int(len(raw_df)),
        "duplicate_rows_removed": int(duplicate_count),
        "clean_row_count": int(len(clean_df)),
        "feature_count": len(FEATURE_COLUMNS),
        "total_missing_values": total_missing,
        "class_distribution": {
            "legitimate": int(len(legit_df)),
            "fraud": int(len(fraud_df)),
            "fraud_percentage": round(float(len(fraud_df) / len(clean_df) * 100), 4),
        },
        "amount_stats": {
            "legitimate": {
                "mean": round(float(legit_df["Amount"].mean()), 2),
                "median": round(float(legit_df["Amount"].median()), 2),
                "p95": round(float(legit_df["Amount"].quantile(0.95)), 2),
                "max": round(float(legit_df["Amount"].max()), 2),
            },
            "fraud": {
                "mean": round(float(fraud_df["Amount"].mean()), 2),
                "median": round(float(fraud_df["Amount"].median()), 2),
                "p95": round(float(fraud_df["Amount"].quantile(0.95)), 2),
                "max": round(float(fraud_df["Amount"].max()), 2),
            },
        },
        "amount_distribution": amount_distribution,
        "hourly_trends": hourly_trends,
    }


def evaluate_model_on_test(
    name: str,
    model_key: str,
    estimator: Any,
    X_test_transformed: np.ndarray,
    y_test: np.ndarray,
    train_seconds: float,
    best_params: dict[str, Any],
    cv_pr_auc: float,
) -> tuple[dict[str, Any], np.ndarray]:
    """Evaluate a fitted classifier on untouched held-out test features."""
    y_prob = estimator.predict_proba(X_test_transformed)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    tn, fp, fn, tp = confusion_matrix(y_test, y_pred).ravel()
    precision = float(precision_score(y_test, y_pred, zero_division=0))
    recall = float(recall_score(y_test, y_pred, zero_division=0))
    f1 = float(f1_score(y_test, y_pred, zero_division=0))
    roc_auc = float(roc_auc_score(y_test, y_prob))
    pr_auc = float(average_precision_score(y_test, y_prob))

    fpr, tpr, _ = roc_curve(y_test, y_prob)
    pr_prec, pr_rec, _ = precision_recall_curve(y_test, y_prob)

    threshold_sweep = []
    for thr in [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]:
        yp = (y_prob >= thr).astype(int)
        t_tn, t_fp, t_fn, t_tp = confusion_matrix(y_test, yp).ravel()
        threshold_sweep.append(
            {
                "threshold": thr,
                "precision": round(float(precision_score(y_test, yp, zero_division=0)), 4),
                "recall": round(float(recall_score(y_test, yp, zero_division=0)), 4),
                "f1": round(float(f1_score(y_test, yp, zero_division=0)), 4),
                "tp": int(t_tp),
                "fp": int(t_fp),
                "fn": int(t_fn),
                "tn": int(t_tn),
            }
        )

    metrics = {
        "name": name,
        "key": model_key,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1_score": round(f1, 4),
        "roc_auc": round(roc_auc, 4),
        "pr_auc": round(pr_auc, 4),
        "cv_pr_auc": round(cv_pr_auc, 4),
        "train_seconds": round(train_seconds, 2),
        "best_params": best_params,
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
        "roc_curve": downsample_curve(fpr, tpr, max_points=120),
        "pr_curve": downsample_curve(pr_rec[::-1], pr_prec[::-1], max_points=120),
        "threshold_sweep": threshold_sweep,
    }
    return metrics, y_prob


def tune_via_cv(
    model_builder,
    param_grid: list[dict[str, Any]],
    X_train: pd.DataFrame,
    y_train: pd.Series,
    cv_splits: int = 3,
) -> tuple[dict[str, Any], float]:
    """Run Stratified K-Fold CV with preprocessor + SMOTE strictly inside each fold."""
    skf = StratifiedKFold(n_splits=cv_splits, shuffle=True, random_state=RANDOM_STATE)
    best_score = -1.0
    best_params: dict[str, Any] = param_grid[0]

    for params in param_grid:
        fold_scores = []
        for train_idx, val_idx in skf.split(X_train, y_train):
            X_tr, X_val = X_train.iloc[train_idx], X_train.iloc[val_idx]
            y_tr, y_val = y_train.iloc[train_idx], y_train.iloc[val_idx]

            pipe = ImbPipeline(
                steps=[
                    ("prep", build_preprocessor()),
                    ("smote", SMOTE(sampling_strategy=0.1, random_state=RANDOM_STATE)),
                    ("clf", model_builder(params)),
                ]
            )
            pipe.fit(X_tr, y_tr)
            val_prob = pipe.predict_proba(X_val)[:, 1]
            fold_scores.append(average_precision_score(y_val, val_prob))

        mean_score = float(np.mean(fold_scores))
        if mean_score > best_score:
            best_score = mean_score
            best_params = params

    return best_params, best_score


def compute_global_shap(
    champion_key: str,
    champion_estimator: Any,
    X_train_scaled: np.ndarray,
    X_test_scaled: np.ndarray,
    y_test: np.ndarray,
    transformed_names: list[str],
) -> tuple[Any, list[dict[str, Any]]]:
    """Compute real SHAP values on stratified held-out test sample and return explainer + global importance."""
    fraud_idx = np.where(y_test == 1)[0]
    legit_idx = np.where(y_test == 0)[0]
    rng = np.random.default_rng(RANDOM_STATE)
    sampled_legit = rng.choice(legit_idx, size=min(400, len(legit_idx)), replace=False)
    eval_idx = np.concatenate([fraud_idx, sampled_legit])
    X_shap = X_test_scaled[eval_idx]

    if champion_key in ("xgboost", "random_forest"):
        explainer = shap.TreeExplainer(champion_estimator)
        shap_vals = explainer.shap_values(X_shap)
        if isinstance(shap_vals, list):
            shap_vals = shap_vals[1]
        elif shap_vals.ndim == 3:
            shap_vals = shap_vals[:, :, 1]
    else:
        bg_idx = rng.choice(len(X_train_scaled), size=min(200, len(X_train_scaled)), replace=False)
        explainer = shap.LinearExplainer(champion_estimator, X_train_scaled[bg_idx])
        shap_vals = explainer.shap_values(X_shap)

    mean_abs = np.mean(np.abs(shap_vals), axis=0)
    mean_fraud = np.mean(shap_vals[: len(fraud_idx)], axis=0)
    mean_legit = np.mean(shap_vals[len(fraud_idx) :], axis=0)

    total_imp = float(np.sum(mean_abs)) or 1.0
    global_importance = []
    for idx, feat in enumerate(transformed_names):
        global_importance.append(
            {
                "feature": feat,
                "mean_abs_shap": round(float(mean_abs[idx]), 5),
                "relative_pct": round(float(mean_abs[idx] / total_imp * 100), 2),
                "mean_fraud_impact": round(float(mean_fraud[idx]), 5),
                "mean_legit_impact": round(float(mean_legit[idx]), 5),
            }
        )

    global_importance.sort(key=lambda r: r["mean_abs_shap"], reverse=True)
    return explainer, global_importance


def run_training() -> None:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Dataset not found at {DATA_PATH}")

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[FraudShield ML] Loading dataset from {DATA_PATH}...")
    raw_df = pd.read_csv(DATA_PATH)
    raw_df["Class"] = raw_df["Class"].astype(int)

    duplicate_count = int(raw_df.duplicated().sum())
    clean_df = raw_df.drop_duplicates().reset_index(drop=True)
    print(f"[FraudShield ML] Raw rows: {len(raw_df):,} | Duplicates removed: {duplicate_count:,} | Clean rows: {len(clean_df):,}")

    eda_stats = compute_eda_stats(raw_df, clean_df, duplicate_count)

    X = clean_df[FEATURE_COLUMNS]
    y = clean_df["Class"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=RANDOM_STATE
    )
    print(f"[FraudShield ML] Train size: {len(X_train):,} (fraud={int(y_train.sum())}) | Test size: {len(X_test):,} (fraud={int(y_test.sum())})")

    # Tune each model strictly inside training CV folds
    print("[FraudShield ML] Tuning Logistic Regression (3-fold Stratified CV with SMOTE inside folds)...")
    lr_params, lr_cv = tune_via_cv(
        lambda p: LogisticRegression(C=p["C"], max_iter=1000, random_state=RANDOM_STATE),
        [{"C": 0.05}, {"C": 0.5}, {"C": 1.0}],
        X_train,
        y_train,
        cv_splits=3,
    )

    print("[FraudShield ML] Tuning Random Forest (3-fold Stratified CV with SMOTE inside folds)...")
    rf_params, rf_cv = tune_via_cv(
        lambda p: RandomForestClassifier(
            n_estimators=p["n_estimators"],
            max_depth=p["max_depth"],
            min_samples_leaf=2,
            n_jobs=-1,
            random_state=RANDOM_STATE,
        ),
        [
            {"n_estimators": 80, "max_depth": 12},
            {"n_estimators": 120, "max_depth": 18},
        ],
        X_train,
        y_train,
        cv_splits=3,
    )

    print("[FraudShield ML] Tuning XGBoost (3-fold Stratified CV with SMOTE inside folds)...")
    xgb_params, xgb_cv = tune_via_cv(
        lambda p: XGBClassifier(
            n_estimators=p["n_estimators"],
            max_depth=p["max_depth"],
            learning_rate=p["learning_rate"],
            subsample=0.8,
            colsample_bytree=0.8,
            eval_metric="aucpr",
            n_jobs=-1,
            random_state=RANDOM_STATE,
        ),
        [
            {"n_estimators": 160, "max_depth": 5, "learning_rate": 0.08},
            {"n_estimators": 220, "max_depth": 6, "learning_rate": 0.08},
        ],
        X_train,
        y_train,
        cv_splits=3,
    )

    # Fit final preprocessor strictly on X_train, resample strictly X_train
    preprocessor = build_preprocessor()
    X_train_scaled = preprocessor.fit_transform(X_train)
    X_test_scaled = preprocessor.transform(X_test)
    transformed_names = get_transformed_feature_names()

    smote = SMOTE(sampling_strategy=0.1, random_state=RANDOM_STATE)
    X_train_res, y_train_res = smote.fit_resample(X_train_scaled, y_train)
    print(f"[FraudShield ML] Resampled training set via SMOTE: {len(X_train_res):,} rows (fraud={int(y_train_res.sum()):,})")

    # Fit final 3 candidate models on resampled training set & evaluate on untouched X_test
    candidates = [
        (
            "Logistic Regression",
            "logistic_regression",
            LogisticRegression(C=lr_params["C"], max_iter=1000, random_state=RANDOM_STATE),
            lr_params,
            lr_cv,
        ),
        (
            "Random Forest",
            "random_forest",
            RandomForestClassifier(
                n_estimators=rf_params["n_estimators"],
                max_depth=rf_params["max_depth"],
                min_samples_leaf=2,
                n_jobs=-1,
                random_state=RANDOM_STATE,
            ),
            rf_params,
            rf_cv,
        ),
        (
            "XGBoost",
            "xgboost",
            XGBClassifier(
                n_estimators=xgb_params["n_estimators"],
                max_depth=xgb_params["max_depth"],
                learning_rate=xgb_params["learning_rate"],
                subsample=0.8,
                colsample_bytree=0.8,
                eval_metric="aucpr",
                n_jobs=-1,
                random_state=RANDOM_STATE,
            ),
            xgb_params,
            xgb_cv,
        ),
    ]

    model_reports = []
    fitted_models: dict[str, Any] = {}
    test_probs: dict[str, np.ndarray] = {}

    for label, key, clf, params, cv_score in candidates:
        t0 = time.perf_counter()
        clf.fit(X_train_res, y_train_res)
        elapsed = time.perf_counter() - t0
        metrics, y_prob = evaluate_model_on_test(
            label, key, clf, X_test_scaled, y_test.to_numpy(), elapsed, params, cv_score
        )
        model_reports.append(metrics)
        fitted_models[key] = clf
        test_probs[key] = y_prob
        print(
            f"[FraudShield ML] {label:20s} | PR-AUC={metrics['pr_auc']:.4f} | ROC-AUC={metrics['roc_auc']:.4f} | "
            f"F1={metrics['f1_score']:.4f} | Precision={metrics['precision']:.4f} | Recall={metrics['recall']:.4f}"
        )

    # Select champion by highest held-out PR-AUC (tie-break by F1, ROC-AUC)
    champion_report = max(
        model_reports, key=lambda m: (m["pr_auc"], m["f1_score"], m["roc_auc"])
    )
    champion_key = champion_report["key"]
    champion_estimator = fitted_models[champion_key]
    for m in model_reports:
        m["is_champion"] = m["key"] == champion_key

    print(f"[FraudShield ML] Champion selected: {champion_report['name']} (PR-AUC={champion_report['pr_auc']:.4f})")

    # Compute genuine SHAP global importances & build explainer
    print("[FraudShield ML] Computing SHAP global feature importances...")
    explainer, global_shap = compute_global_shap(
        champion_key,
        champion_estimator,
        X_train_scaled,
        X_test_scaled,
        y_test.to_numpy(),
        transformed_names,
    )

    # Serialize champion bundle & SHAP explainer
    model_version = "v2.4.0-ulb"
    bundle = {
        "model": champion_estimator,
        "preprocessor": preprocessor,
        "feature_columns": FEATURE_COLUMNS,
        "transformed_feature_names": transformed_names,
        "model_key": champion_key,
        "model_name": champion_report["name"],
        "model_version": model_version,
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }
    joblib.dump(bundle, ARTIFACTS_DIR / "champion_model.joblib")
    joblib.dump(explainer, ARTIFACTS_DIR / "shap_explainer.joblib")

    # Export stratified held-out evaluation subset (all test fraud cases + stratified sample of test legit cases)
    # for seeding realistic database monitoring records & simulator test presets
    champ_probs = test_probs[champion_key]
    test_export_df = X_test.copy()
    test_export_df["ActualClass"] = y_test.to_numpy()
    test_export_df["PredictedProb"] = np.round(champ_probs, 6)

    fraud_test_rows = test_export_df[test_export_df["ActualClass"] == 1]
    legit_test_rows = test_export_df[test_export_df["ActualClass"] == 0]
    # Include borderline / high-prob legit cases + random sample of normal legit cases up to 1,200 total
    high_prob_legit = legit_test_rows.sort_values("PredictedProb", ascending=False).head(45)
    remaining_legit = legit_test_rows.drop(high_prob_legit.index).sample(
        n=min(1060, len(legit_test_rows) - len(high_prob_legit)), random_state=RANDOM_STATE
    )
    seeded_eval_df = pd.concat([fraud_test_rows, high_prob_legit, remaining_legit]).sort_values("Time").reset_index(drop=True)
    seeded_eval_df.to_csv(ARTIFACTS_DIR / "heldout_eval_sample.csv", index=False)

    evaluation_report = {
        "model_version": model_version,
        "trained_at": bundle["trained_at"],
        "champion_key": champion_key,
        "champion_name": champion_report["name"],
        "feature_columns": FEATURE_COLUMNS,
        "transformed_feature_names": transformed_names,
        "split_summary": {
            "train_rows_before_smote": int(len(X_train)),
            "train_fraud_before_smote": int(y_train.sum()),
            "train_rows_after_smote": int(len(X_train_res)),
            "train_fraud_after_smote": int(y_train_res.sum()),
            "smote_sampling_strategy": 0.1,
            "test_rows": int(len(X_test)),
            "test_fraud": int(y_test.sum()),
            "test_legitimate": int((y_test == 0).sum()),
            "leakage_prevention": "Deduplicated prior to split; RobustScaler fit strictly on X_train; SMOTE applied strictly inside CV folds and final X_train.",
        },
        "eda": eda_stats,
        "models": model_reports,
        "global_shap_importance": global_shap,
    }
    with open(ARTIFACTS_DIR / "evaluation_report.json", "w", encoding="utf-8") as f:
        json.dump(evaluation_report, f, indent=2)

    print(f"[FraudShield ML] Artifacts successfully saved to {ARTIFACTS_DIR}")


if __name__ == "__main__":
    run_training()
