"""Machine learning inference and SHAP explainability service for FraudShield AI."""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.core.config import settings

FEATURE_DESCRIPTIONS: dict[str, str] = {
    "Time": "Elapsed seconds in transaction sequence window (velocity & time-of-day behavior)",
    "Amount": "Transaction monetary value (USD)",
    "V14": "Primary PCA behavioral signal strongly correlated with card-present/velocity anomalies",
    "V17": "PCA latent component sensitive to rapid sequential authorization spikes",
    "V12": "PCA latent component capturing merchant-category & channel divergence",
    "V10": "PCA latent component tracking cross-session spending deviation",
    "V4": "PCA latent component linked to authorization risk & card verification drift",
    "V11": "PCA latent component reflecting geographic/terminal consistency",
    "V3": "PCA latent component reflecting historical cardholder baseline deviation",
    "V16": "PCA latent component capturing ticket-size vs merchant profile mismatch",
    "V7": "PCA latent component capturing amount-to-frequency irregularity",
    "V2": "PCA latent component tracking short-window spend acceleration",
}


class MLService:
    """Singleton-style service managing loaded ML artifacts and SHAP inference."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.loaded: bool = False
        self.bundle: dict[str, Any] | None = None
        self.explainer: Any | None = None
        self.evaluation_report: dict[str, Any] | None = None
        self.load_error: str | None = None

    def load(self, artifacts_dir: Path | None = None) -> bool:
        target_dir = artifacts_dir or settings.ARTIFACTS_DIR
        model_path = target_dir / "champion_model.joblib"
        explainer_path = target_dir / "shap_explainer.joblib"
        report_path = target_dir / "evaluation_report.json"

        with self._lock:
            try:
                if not model_path.exists():
                    self.load_error = f"Model artifact not found at {model_path}"
                    self.loaded = False
                    return False

                self.bundle = joblib.load(model_path)
                self.explainer = joblib.load(explainer_path) if explainer_path.exists() else None
                if report_path.exists():
                    with open(report_path, "r", encoding="utf-8") as f:
                        self.evaluation_report = json.load(f)
                self.loaded = True
                self.load_error = None
                return True
            except Exception as exc:
                  import traceback
                  traceback.print_exc()
                  self.load_error = str(exc)
                  self.loaded = False
                  return False

    @property
    def model_name(self) -> str:
        if self.bundle:
            return str(self.bundle.get("model_name", "XGBoost"))
        return "Unloaded"

    @property
    def model_version(self) -> str:
        if self.bundle:
            return str(self.bundle.get("model_version", "v2.4.0-ulb"))
        return "unloaded"

    @property
    def feature_columns(self) -> list[str]:
        if self.bundle:
            return list(self.bundle["feature_columns"])
        return ["Time"] + [f"V{i}" for i in range(1, 29)] + ["Amount"]

    @staticmethod
    def classify_risk(
        probability: float,
        medium_thr: float = 0.35,
        high_thr: float = 0.70,
        critical_thr: float = 0.90,
    ) -> str:
        if probability >= critical_thr:
            return "Critical"
        if probability >= high_thr:
            return "High"
        if probability >= medium_thr:
            return "Medium"
        return "Low"

    def _prepare_dataframe(self, features: dict[str, float]) -> pd.DataFrame:
        cols = self.feature_columns
        row = {col: float(features.get(col, 0.0)) for col in cols}
        return pd.DataFrame([row], columns=cols)

    def predict_and_explain(
        self,
        features: dict[str, float],
        medium_thr: float = 0.35,
        high_thr: float = 0.70,
        critical_thr: float = 0.90,
    ) -> dict[str, Any]:
        if not self.loaded or not self.bundle:
            raise RuntimeError(self.load_error or "ML model artifacts are not loaded.")

        model = self.bundle["model"]
        preprocessor = self.bundle["preprocessor"]
        transformed_names: list[str] = self.bundle["transformed_feature_names"]

        df = self._prepare_dataframe(features)
        X_scaled = preprocessor.transform(df)
        prob = float(model.predict_proba(X_scaled)[0, 1])
        pred_class = int(prob >= 0.5)
        risk_category = self.classify_risk(prob, medium_thr, high_thr, critical_thr)

        explanation = self._compute_shap_explanation(
            features=features,
            X_scaled=X_scaled,
            transformed_names=transformed_names,
            probability=prob,
            risk_category=risk_category,
        )

        return {
            "predicted_probability": round(prob, 6),
            "predicted_class": pred_class,
            "risk_category": risk_category,
            "explanation": explanation,
        }

    def _compute_shap_explanation(
        self,
        features: dict[str, float],
        X_scaled: np.ndarray,
        transformed_names: list[str],
        probability: float,
        risk_category: str,
    ) -> dict[str, Any]:
        if self.explainer is None:
            return {
                "base_value": 0.0,
                "prediction_probability": round(probability, 6),
                "risk_category": risk_category,
                "model_name": self.model_name,
                "model_version": self.model_version,
                "summary_text": "SHAP explainer unavailable.",
                "top_positive_drivers": [],
                "top_negative_drivers": [],
                "all_contributions": [],
            }

        raw_shap = self.explainer.shap_values(X_scaled)
        expected_val = getattr(self.explainer, "expected_value", 0.0)

        if isinstance(raw_shap, list):
            shap_vec = np.asarray(raw_shap[1][0], dtype=float)
            base_val = float(expected_val[1] if isinstance(expected_val, (list, np.ndarray)) else expected_val)
        elif np.asarray(raw_shap).ndim == 3:
            shap_vec = np.asarray(raw_shap[0, :, 1], dtype=float)
            base_val = float(expected_val[1] if isinstance(expected_val, (list, np.ndarray)) else expected_val)
        else:
            shap_vec = np.asarray(raw_shap[0], dtype=float)
            if isinstance(expected_val, (list, np.ndarray)):
                base_val = float(np.asarray(expected_val).ravel()[0])
            else:
                base_val = float(expected_val)

        total_abs = float(np.sum(np.abs(shap_vec))) or 1.0
        contributions: list[dict[str, Any]] = []

        for idx, feat in enumerate(transformed_names):
            sv = float(shap_vec[idx])
            raw_val = float(features.get(feat, 0.0))
            direction = "increases_risk" if sv >= 0 else "reduces_risk"
            mag_pct = round(abs(sv) / total_abs * 100.0, 2)
            desc = FEATURE_DESCRIPTIONS.get(
                feat,
                f"PCA-transformed behavioral feature {feat} (orthogonal risk factor)",
            )
            impact_word = "elevated" if sv > 0.05 else "slightly increased" if sv > 0 else "mitigated" if sv < -0.05 else "slightly lowered"
            val_display = f"${raw_val:,.2f}" if feat == "Amount" else f"{raw_val:,.0f}s" if feat == "Time" else f"{raw_val:.3f}"
            analyst_note = (
                f"{feat} ({val_display}) {impact_word} fraud risk score ({sv:+.4f} SHAP log-odds). {desc}."
            )
            contributions.append(
                {
                    "feature": feat,
                    "feature_value": round(raw_val, 5),
                    "shap_value": round(sv, 5),
                    "direction": direction,
                    "magnitude_pct": mag_pct,
                    "analyst_note": analyst_note,
                }
            )

        contributions.sort(key=lambda c: abs(c["shap_value"]), reverse=True)
        positives = [c for c in contributions if c["shap_value"] > 0][:6]
        negatives = [c for c in contributions if c["shap_value"] < 0][:6]

        # Build concise plain-English summary for financial analysts
        top_pos_names = ", ".join(f"{c['feature']} ({c['shap_value']:+.2f})" for c in positives[:3])
        top_neg_names = ", ".join(f"{c['feature']} ({c['shap_value']:+.2f})" for c in negatives[:2])
        if probability >= 0.70:
            summary = (
                f"High-confidence anomaly signal ({probability * 100:.1f}% predicted risk). "
                f"Primary risk drivers: {top_pos_names or 'none'}."
            )
        elif probability >= 0.35:
            summary = (
                f"Moderate / borderline risk signal ({probability * 100:.1f}% predicted risk). "
                f"Upward drivers ({top_pos_names or 'minimal'}) are partially offset by {top_neg_names or 'baseline patterns'}."
            )
        else:
            summary = (
                f"Low risk profile ({probability * 100:.1f}% predicted risk). "
                f"Protective signals ({top_neg_names or 'normal baseline'}) keep risk well below review thresholds."
            )

        return {
            "base_value": round(base_val, 5),
            "prediction_probability": round(probability, 6),
            "risk_category": risk_category,
            "model_name": self.model_name,
            "model_version": self.model_version,
            "summary_text": summary,
            "top_positive_drivers": positives,
            "top_negative_drivers": negatives,
            "all_contributions": contributions,
        }


ml_service = MLService()
