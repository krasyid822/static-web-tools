"""Application configuration loaded from environment variables."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Immutable application settings."""

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_exp_minutes: int = 60
    db_path: str = "tasks.db"


def get_settings(db_path: str | None = None) -> Settings:
    """Load settings from environment with safe local defaults."""
    secret = os.getenv("JWT_SECRET", "dev-only-ephemeral-secret-change-in-prod")
    resolved_db = db_path or os.getenv("TASKS_DB_PATH", "tasks.db")
    return Settings(jwt_secret=secret, db_path=resolved_db)
