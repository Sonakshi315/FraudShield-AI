"""FraudShield AI FastAPI application entrypoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.routes import (
    alerts,
    analytics,
    auth,
    dashboard,
    explainability,
    models,
    predictions,
    settings as settings_route,
    transactions,
)
from app.core.config import settings
from app.db.seed import seed_database
from app.db.session import Base, SessionLocal, engine, get_database_dialect
from app.services.ml_service import ml_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize schema & load ML artifacts on startup
    Base.metadata.create_all(bind=engine)
    ml_service.load()

    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Institutional financial fraud detection, transaction monitoring, and SHAP explainability platform.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(transactions.router)
app.include_router(predictions.router)
app.include_router(explainability.router)
app.include_router(analytics.router)
app.include_router(models.router)
app.include_router(alerts.router)
app.include_router(settings_route.router)


@app.get("/api/health", tags=["System"])
def health_check():
    db_ok = False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    return {
        "status": "healthy" if (db_ok and ml_service.loaded) else "degraded",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database_connected": db_ok,
        "database_dialect": get_database_dialect(),
        "model_loaded": ml_service.loaded,
        "model_name": ml_service.model_name,
        "model_version": ml_service.model_version,
        "model_error": ml_service.load_error,
    }
