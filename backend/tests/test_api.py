"""End-to-end integration tests for FraudShield AI FastAPI backend and ML service."""

import asyncio
import os
from pathlib import Path

import httpx

# Use an isolated test SQLite database so production/dev DB stays clean
TEST_DB = Path(__file__).resolve().parent / "test_fraudshield.db"
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

from app.db.session import engine  # noqa: E402
from app.main import app, lifespan  # noqa: E402


async def _run_api_flow():
    async with lifespan(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            # 1. Health & ML model verification
            health = await client.get("/api/health")
            assert health.status_code == 200
            hdata = health.json()
            assert hdata["database_connected"] is True
            assert hdata["model_loaded"] is True
            assert hdata["model_name"] in ("Random Forest", "XGBoost", "Logistic Regression")

            # 2. Protected route rejects unauthenticated requests
            unauth = await client.get("/api/dashboard/summary")
            assert unauth.status_code == 401

            # 3. Register new analyst & login with demo analyst
            reg = await client.post(
                "/api/auth/register",
                json={
                    "email": "qa.analyst@fraudshield.ai",
                    "full_name": "QA Analyst",
                    "password": "TestPassword123",
                    "role": "Risk Engineer",
                    "organization": "QA Ops",
                },
            )
            assert reg.status_code == 201
            assert "access_token" in reg.json()

            login = await client.post(
                "/api/auth/login",
                json={"email": "analyst@fraudshield.ai", "password": "FraudShield2026!"},
            )
            assert login.status_code == 200
            token = login.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            # 4. Dashboard telemetry
            dash = await client.get("/api/dashboard/summary", headers=headers)
            assert dash.status_code == 200
            ddata = dash.json()
            assert ddata["kpis"]["total_transactions"] > 0
            assert ddata["kpis"]["dataset_baseline_transactions"] == 283726
            assert len(ddata["risk_distribution"]) == 4

            # 5. Transaction monitoring + search + detail
            txns = await client.get("/api/transactions?page=1&page_size=10", headers=headers)
            assert txns.status_code == 200
            items = txns.json()["items"]
            assert len(items) == 10
            first_id = items[0]["id"]

            detail = await client.get(f"/api/transactions/{first_id}", headers=headers)
            assert detail.status_code == 200
            assert detail.json()["explanation"] is not None
            assert len(detail.json()["explanation"]["all_contributions"]) == 30

            # 6. Simulator samples & real-time prediction + SHAP + persistence + alert
            samples = await client.get("/api/predictions/samples", headers=headers)
            assert samples.status_code == 200
            sample_list = samples.json()
            assert len(sample_list) >= 2
            fraud_sample = next((s for s in sample_list if s["dataset_actual_class"] == 1), sample_list[-1])

            sim = await client.post(
                "/api/predictions/simulate",
                headers=headers,
                json={"features": fraud_sample["features"], "persist": True, "notes": "Automated QA test"},
            )
            assert sim.status_code == 200
            sim_data = sim.json()
            assert 0.0 <= sim_data["predicted_probability"] <= 1.0
            assert sim_data["transaction"] is not None
            assert len(sim_data["explanation"]["all_contributions"]) == 30

            # 7. Transaction review workflow
            sim_txn_id = sim_data["transaction"]["id"]
            review = await client.patch(
                f"/api/transactions/{sim_txn_id}/review",
                headers=headers,
                json={"prediction_status": "Under Review", "reviewer_notes": "Escalated in QA"},
            )
            assert review.status_code == 200
            assert review.json()["prediction_status"] == "Under Review"

            # 8. Explainability, Analytics, Model Performance, Alerts, Settings
            glob_shap = await client.get("/api/explainability/global", headers=headers)
            assert glob_shap.status_code == 200
            assert len(glob_shap.json()["features"]) == 30

            analytics = await client.get("/api/analytics/overview", headers=headers)
            assert analytics.status_code == 200
            assert len(analytics.json()["models"]) == 3

            models_perf = await client.get("/api/models/performance", headers=headers)
            assert models_perf.status_code == 200
            assert models_perf.json()["eda_summary"]["raw_row_count"] == 284807

            alerts = await client.get("/api/alerts", headers=headers)
            assert alerts.status_code == 200
            assert alerts.json()["total"] > 0

            thr = await client.get("/api/settings/thresholds", headers=headers)
            assert thr.status_code == 200
            assert thr.json()["medium_risk_threshold"] == 0.35


def test_full_fraudshield_api_flow():
    try:
        asyncio.run(_run_api_flow())
    finally:
        engine.dispose()
        if TEST_DB.exists():
            TEST_DB.unlink()
