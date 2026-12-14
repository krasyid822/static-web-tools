import os
import pytest
from fastapi.testclient import TestClient
import app as baseline_app


@pytest.fixture()
def client(tmp_path):
    db_file = str(tmp_path / "test_baseline.db")
    baseline_app.DB_PATH = db_file
    baseline_app.init_db()
    with TestClient(baseline_app.app) as c:
        yield c


def _register_and_login(client: TestClient, email: str, password: str = "secret123") -> str:
    res = client.post("/auth/register", json={"email": email, "password": password})
    assert res.status_code == 201
    login_res = client.post("/auth/login", json={"email": email, "password": password})
    assert login_res.status_code == 200
    return login_res.json()["access_token"]


def test_register_duplicate_email(client: TestClient):
    client.post("/auth/register", json={"email": "a@example.com", "password": "secret123"})
    res = client.post("/auth/register", json={"email": "a@example.com", "password": "secret123"})
    assert res.status_code in (400, 409)


def test_login_invalid_credentials(client: TestClient):
    res = client.post("/auth/login", json={"email": "none@example.com", "password": "wrong"})
    assert res.status_code == 401


def test_crud_task_happy_path(client: TestClient):
    token = _register_and_login(client, "user1@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    created = client.post("/tasks", json={"title": "Belajar", "description": "RPL"}, headers=headers)
    assert created.status_code == 201
    task_id = created.json()["id"]

    listed = client.get("/tasks", headers=headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    updated = client.put(
        f"/tasks/{task_id}",
        json={"title": "Belajar Lanjut", "description": "RPL 2", "completed": True},
        headers=headers,
    )
    assert updated.status_code == 200

    deleted = client.delete(f"/tasks/{task_id}", headers=headers)
    assert deleted.status_code == 200


def test_task_ownership_isolation(client: TestClient):
    token_a = _register_and_login(client, "alice@example.com")
    token_b = _register_and_login(client, "bob@example.com")

    created = client.post(
        "/tasks",
        json={"title": "Private Alice", "description": "Secret"},
        headers={"Authorization": f"Bearer {token_a}"},
    )
    task_id = created.json()["id"]

    # Bob tidak boleh membaca, mengubah, atau menghapus task milik Alice
    res_get = client.get(f"/tasks/{task_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert res_get.status_code in (403, 404)

    res_put = client.put(
        f"/tasks/{task_id}",
        json={"title": "Hacked", "description": "X", "completed": True},
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert res_put.status_code in (403, 404)

    res_del = client.delete(f"/tasks/{task_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert res_del.status_code in (403, 404)
