import os
import json
import sqlite3
import hashlib
from typing import Optional
import jwt
from fastapi import FastAPI, HTTPException, Header
from pydantic import BaseModel

SECRET_KEY = "super-secret-hardcoded-key-123"
DB_PATH = "tasks_baseline.db"

app = FastAPI(title="Task API Baseline")


def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    conn.execute(
        "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, password TEXT)"
    )
    conn.execute(
        "CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title TEXT, description TEXT, completed INTEGER DEFAULT 0)"
    )
    conn.commit()
    conn.close()


init_db()


class UserIn(BaseModel):
    email: str
    password: str


class TaskIn(BaseModel):
    title: str
    description: Optional[str] = ""
    completed: bool = False


def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    token = authorization.split(" ")[1]
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        return payload["user_id"]
    except:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.post("/auth/register", status_code=201)
def register(user: UserIn):
    conn = get_db()
    hashed = hashlib.md5(user.password.encode()).hexdigest()
    try:
        cur = conn.execute(
            f"INSERT INTO users (email, password) VALUES ('{user.email}', '{hashed}')"
        )
        conn.commit()
        return {"id": cur.lastrowid, "email": user.email}
    except Exception:
        raise HTTPException(status_code=400, detail="Email already exists")
    finally:
        conn.close()


@app.post("/auth/login")
def login(user: UserIn):
    conn = get_db()
    hashed = hashlib.md5(user.password.encode()).hexdigest()
    row = conn.execute(
        f"SELECT * FROM users WHERE email = '{user.email}' AND password = '{hashed}'"
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = jwt.encode({"user_id": row["id"]}, SECRET_KEY, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer"}


@app.post("/tasks", status_code=201)
def create_task(task: TaskIn, authorization: Optional[str] = Header(None)):
    user_id = get_current_user(authorization)
    conn = get_db()
    cur = conn.execute(
        "INSERT INTO tasks (user_id, title, description, completed) VALUES (?, ?, ?, ?)",
        (user_id, task.title, task.description, int(task.completed)),
    )
    conn.commit()
    task_id = cur.lastrowid
    conn.close()
    return {"id": task_id, "user_id": user_id, "title": task.title, "description": task.description, "completed": task.completed}


@app.get("/tasks")
def list_tasks(authorization: Optional[str] = Header(None)):
    user_id = get_current_user(authorization)
    conn = get_db()
    rows = conn.execute("SELECT * FROM tasks WHERE user_id = ?", (user_id,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.get("/tasks/{task_id}")
def get_task(task_id: int, authorization: Optional[str] = Header(None)):
    get_current_user(authorization)
    conn = get_db()
    row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Task not found")
    return dict(row)


@app.put("/tasks/{task_id}")
def update_task(task_id: int, task: TaskIn, authorization: Optional[str] = Header(None)):
    get_current_user(authorization)
    conn = get_db()
    conn.execute(
        "UPDATE tasks SET title = ?, description = ?, completed = ? WHERE id = ?",
        (task.title, task.description, int(task.completed), task_id),
    )
    conn.commit()
    conn.close()
    return {"id": task_id, "title": task.title, "description": task.description, "completed": task.completed}


@app.delete("/tasks/{task_id}")
def delete_task(task_id: int, authorization: Optional[str] = Header(None)):
    get_current_user(authorization)
    conn = get_db()
    conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
    conn.commit()
    conn.close()
    return {"deleted": True}
