"""Shared pytest fixtures for with-framework tests."""

import pytest
from app.main import create_app
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path):
    """Provide an isolated FastAPI TestClient backed by a temporary SQLite DB."""
    db_file = str(tmp_path / "test_framework.db")
    application = create_app(db_path=db_file)
    with TestClient(application) as test_client:
        yield test_client
