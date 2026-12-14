"""FastAPI application factory."""

from fastapi import FastAPI

from app.config import get_settings
from app.database import init_db
from app.routers.auth import router as auth_router
from app.routers.tasks import router as tasks_router


def create_app(db_path: str | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings(db_path=db_path)
    init_db(settings.db_path)

    application = FastAPI(title="Task API (With Framework)")
    application.state.settings = settings
    application.include_router(auth_router)
    application.include_router(tasks_router)
    return application


app = create_app()
