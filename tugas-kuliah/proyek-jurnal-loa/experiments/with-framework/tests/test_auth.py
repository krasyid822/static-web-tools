"""Authentication endpoint tests."""

from fastapi.testclient import TestClient


def test_register_and_login_success(client: TestClient):
    """User can register and obtain a valid JWT token."""
    reg = client.post("/auth/register", json={"email": "alice@example.com", "password": "strongpassword"})
    assert reg.status_code == 201
    assert reg.json()["email"] == "alice@example.com"

    login = client.post("/auth/login", json={"email": "alice@example.com", "password": "strongpassword"})
    assert login.status_code == 200
    body = login.json()
    assert "access_token" in body
    assert body["token_type"] == "bearer"


def test_register_duplicate_email_rejected(client: TestClient):
    """Duplicate email registration returns HTTP 409."""
    client.post("/auth/register", json={"email": "dup@example.com", "password": "strongpassword"})
    res = client.post("/auth/register", json={"email": "dup@example.com", "password": "strongpassword"})
    assert res.status_code == 409


def test_login_invalid_credentials(client: TestClient):
    """Invalid password or unknown email returns HTTP 401."""
    client.post("/auth/register", json={"email": "bob@example.com", "password": "strongpassword"})
    res = client.post("/auth/login", json={"email": "bob@example.com", "password": "wrongpassword"})
    assert res.status_code == 401
