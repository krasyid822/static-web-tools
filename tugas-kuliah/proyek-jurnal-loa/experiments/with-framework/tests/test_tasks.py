"""Task CRUD and authorization isolation tests."""

from fastapi.testclient import TestClient


def _auth_header(client: TestClient, email: str, password: str = "strongpassword") -> dict[str, str]:
    """Register, login, and return Authorization header."""
    client.post("/auth/register", json={"email": email, "password": password})
    res = client.post("/auth/login", json={"email": email, "password": password})
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_task_crud_happy_path(client: TestClient):
    """Authenticated user can create, list, read, update, and delete own tasks."""
    headers = _auth_header(client, "user1@example.com")

    created = client.post("/tasks", json={"title": "Belajar", "description": "RPL"}, headers=headers)
    assert created.status_code == 201
    task_id = created.json()["id"]

    listed = client.get("/tasks", headers=headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    fetched = client.get(f"/tasks/{task_id}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["title"] == "Belajar"

    updated = client.put(
        f"/tasks/{task_id}",
        json={"title": "Belajar Lanjut", "description": "RPL 2", "completed": True},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["completed"] is True

    deleted = client.delete(f"/tasks/{task_id}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/tasks/{task_id}", headers=headers).status_code == 404


def test_task_ownership_isolation(client: TestClient):
    """User B cannot read, update, or delete tasks owned by User A."""
    headers_a = _auth_header(client, "alice@example.com")
    headers_b = _auth_header(client, "bob@example.com")

    created = client.post("/tasks", json={"title": "Private Alice", "description": "Secret"}, headers=headers_a)
    task_id = created.json()["id"]

    assert client.get(f"/tasks/{task_id}", headers=headers_b).status_code == 404
    assert (
        client.put(
            f"/tasks/{task_id}",
            json={"title": "Hacked", "description": "X", "completed": True},
            headers=headers_b,
        ).status_code
        == 404
    )
    assert client.delete(f"/tasks/{task_id}", headers=headers_b).status_code == 404


def test_unauthenticated_access_rejected(client: TestClient):
    """Requests without a valid JWT are rejected with HTTP 401."""
    assert client.get("/tasks").status_code == 401
    assert client.get("/tasks", headers={"Authorization": "Bearer invalid.token.here"}).status_code == 401
