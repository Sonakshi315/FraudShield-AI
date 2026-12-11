# FraudShield AI

**Institutional Financial Fraud Monitoring, ML Risk Scoring, and SHAP Explainability Platform**

FraudShield AI is a full-stack financial risk operations system built for fraud analysts and risk engineering teams. It combines a genuine machine learning training pipeline on the ULB Credit Card Fraud Detection dataset (284,807 transactions), a FastAPI inference & case-management backend, PostgreSQL/SQLite persistence, SHAP feature attribution, and an institutional React + TypeScript console.

---

## System Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Tailwind<br/>(Recharts, Lucide, Vite)"]
    NGINX["Nginx / Vite Dev Proxy"]
    API["FastAPI Backend<br/>(JWT Auth, REST Endpoints, Validation)"]
    ML["ML &amp; SHAP Engine<br/>(Scikit-learn, XGBoost, Imbalanced-learn, SHAP)"]
    DB[("PostgreSQL 16<br/>(SQLAlchemy ORM; SQLite local fallback)")]
    ART[("Serialized Artifacts<br/>champion_model.joblib<br/>shap_explainer.joblib<br/>evaluation_report.json")]

    UI -->|HTTPS / JSON| NGINX
    NGINX -->|/api/*| API
    API -->|ORM Queries| DB
    API -->|Score &amp; Explain| ML
    ML -->|Loads at startup| ART
```

---

## Database Schema (Entity-Relationship)

```mermaid
erDiagram
    USERS {
        int id PK
        string email UK
        string full_name
        string role
        string organization
        string hashed_password
        boolean is_active
        datetime created_at
    }

    TRANSACTIONS {
        int id PK
        string transaction_code UK
        datetime timestamp
        float time_seconds
        float amount
        json features
        int actual_class
        float predicted_probability
        int predicted_class
        string risk_category
        string prediction_status
        string source
        string model_version
        text reviewer_notes
        string reviewed_by
        datetime reviewed_at
        datetime created_at
    }

    ALERTS {
        int id PK
        string alert_code UK
        int transaction_id FK
        string severity
        string title
        text description
        float probability
        boolean is_read
        string status
        datetime created_at
    }

    SYSTEM_SETTINGS {
        int id PK
        string key UK
        string value
        datetime updated_at
    }

    TRANSACTIONS ||--o{ ALERTS : "triggers"
```

---

## Machine Learning Pipeline & Verified Benchmarks

Implemented in [`backend/ml/train_pipeline.py`](backend/ml/train_pipeline.py) using the ULB Credit Card Fraud Detection dataset (`Time`, `V1`–`V28`, `Amount`, `Class`):

- **Data Hygiene**: Audited `284,807` raw rows (`0` missing values); removed `1,081` exact duplicate rows *prior* to splitting to prevent cross-split leakage (`283,726` clean rows: `283,253` legitimate, `473` fraud, `0.1667%` fraud rate).
- **Zero-Leakage Preprocessing**: Stratified 80/20 split (`226,980` train / `56,746` untouched held-out test). `RobustScaler` fit strictly on `X_train` (`Time` and `Amount`).
- **Imbalance Handling**: `SMOTE(sampling_strategy=0.1)` applied strictly inside 3-fold `StratifiedKFold` training folds and the final training split (`249,262` resampled train rows, `22,660` fraud) — never on validation or test rows.

### Held-Out Test Set Evaluation (`56,746` rows, `95` fraud cases)

| Model | PR-AUC | ROC-AUC | Precision | Recall | F1-Score | Status |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Random Forest** | **0.8264** | 0.9651 | **92.41%** | 76.84% | **0.8391** | **Champion** |
| XGBoost | 0.8160 | **0.9739** | 82.42% | 78.95% | 0.8065 | Candidate |
| Logistic Regression | 0.6892 | 0.9652 | 40.86% | **80.00%** | 0.5409 | Baseline |

- **Explainability**: `shap.TreeExplainer` computes both global held-out `mean(|SHAP|)` feature importance and live per-transaction SHAP log-odds contributions translated into plain-English analyst notes.

---

## Application Pages

1. **Login & Registration** (`/login`, `/register`): JWT-authenticated analyst sign-in and account provisioning, plus clearly labeled evaluation credentials (`analyst@fraudshield.ai` / `FraudShield2026!`).
2. **Executive Dashboard** (`/dashboard`): Monitored transaction KPIs, 2-hour bucketed transaction volume & anomaly trend charts, risk tier breakdown bar, active champion telemetry, and recent suspicious queue.
3. **Transaction Monitoring** (`/transactions`): Compact financial table with search, risk tier/status/ground-truth/date filters, column sorting, and pagination.
4. **Transaction Details** (`/transactions/:id`): Full risk disposition workflow (`Under Review`, `Flagged`, `Cleared`, `Confirmed Fraud`, `False Positive`), reviewer notes, live SHAP waterfall, and collapsible 30-feature vector.
5. **Fraud Prediction Simulator** (`/simulator`): Interactive 30-feature scoring form (`Time`, `Amount`, `V1`–`V28`) with held-out sample presets, explicit separation between model risk prediction and confirmed fraud, and real-time SHAP attribution.
6. **Fraud Analytics** (`/analytics`): 48-hour dataset volume & fraud rate trends, normalized ticket-size distributions, model benchmark charts, ROC & Precision-Recall curves, confusion matrices, and global SHAP importance.
7. **Explainable AI** (`/explainability`): Global SHAP attribution table and interactive per-transaction SHAP waterfall inspector.
8. **Model Performance** (`/models`): Classifier benchmarks, leakage-prevention audit summary, and threshold sensitivity sweep (`0.1`–`0.9`).
9. **Alerts & Notifications** (`/alerts`): High- and medium-risk alert triage queue with severity/read/workflow filters, mark read/unread, acknowledge/resolve, and direct transaction links.
10. **Settings & Profile** (`/settings`): Analyst profile updates, password rotation, and persistent risk threshold configuration with confirmation dialogs.

---

## Local Development Setup

### Prerequisites
- Python 3.11+
- Node.js 20+
- PostgreSQL 16 (optional for local dev — defaults to SQLite `./fraudshield.db` if `DATABASE_URL` is not overridden)

### 1. Train or Verify ML Artifacts
Place `creditcard.csv` in `backend/data/creditcard.csv` (284,807 ULB rows) and run:
```bash
cd backend
python -m pip install -r requirements.txt
python ml/train_pipeline.py
```
Artifacts are written to `backend/artifacts/` (`champion_model.joblib`, `shap_explainer.joblib`, `evaluation_report.json`, `heldout_eval_sample.csv`).

### 2. Start Backend API
```bash
cd backend
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
Health check: `GET http://localhost:8000/api/health`

### 3. Start Frontend Dev Server
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Docker Compose Deployment (PostgreSQL + FastAPI + Nginx)

1. Ensure `backend/artifacts/` contains the trained model artifacts.
2. Launch all services:
```bash
docker compose up --build -d
```
3. Access the platform at `http://localhost:3000` (API exposed on `:8000`, PostgreSQL 16 on `:5432`).

---

## Running Integration Tests

```bash
cd backend
python -m pytest tests/test_api.py -v
```
