"""Task CRUD endpoints with strict ownership enforcement."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import Settings
from app.database import get_connection
from app.models import TaskCreateRequest, TaskResponse
from app.routers.auth import get_current_user_id, get_settings_dep

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _row_to_task(row: object) -> TaskResponse:
    """Convert a SQLite row to a TaskResponse model."""
    return TaskResponse(
        id=int(row["id"]),
        user_id=int(row["user_id"]),
        title=str(row["title"]),
        description=str(row["description"]),
        completed=bool(row["completed"]),
    )


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreateRequest,
    user_id: Annotated[int, Depends(get_current_user_id)],
    settings: Annotated[Settings, Depends(get_settings_dep)],
) -> TaskResponse:
    """Create a new task owned by the authenticated user."""
    with get_connection(settings.db_path) as conn:
        cur = conn.execute(
            "INSERT INTO tasks (user_id, title, description, completed) VALUES (?, ?, ?, ?)",
            (user_id, payload.title, payload.description, int(payload.completed)),
        )
        conn.commit()
        task_id = int(cur.lastrowid)
    return TaskResponse(
        id=task_id,
        user_id=user_id,
        title=payload.title,
        description=payload.description,
        completed=payload.completed,
    )


@router.get("", response_model=list[TaskResponse])
def list_tasks(
    user_id: Annotated[int, Depends(get_current_user_id)],
    settings: Annotated[Settings, Depends(get_settings_dep)],
) -> list[TaskResponse]:
    """List all tasks belonging to the authenticated user."""
    with get_connection(settings.db_path) as conn:
        rows = conn.execute(
            "SELECT id, user_id, title, description, completed FROM tasks WHERE user_id = ? ORDER BY id ASC",
            (user_id,),
        ).fetchall()
    return [_row_to_task(row) for row in rows]


@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    user_id: Annotated[int, Depends(get_current_user_id)],
    settings: Annotated[Settings, Depends(get_settings_dep)],
) -> TaskResponse:
    """Retrieve a single task if owned by the authenticated user."""
    with get_connection(settings.db_path) as conn:
        row = conn.execute(
            "SELECT id, user_id, title, description, completed FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return _row_to_task(row)


@router.put("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    payload: TaskCreateRequest,
    user_id: Annotated[int, Depends(get_current_user_id)],
    settings: Annotated[Settings, Depends(get_settings_dep)],
) -> TaskResponse:
    """Update a task if owned by the authenticated user."""
    with get_connection(settings.db_path) as conn:
        cur = conn.execute(
            "UPDATE tasks SET title = ?, description = ?, completed = ? WHERE id = ? AND user_id = ?",
            (payload.title, payload.description, int(payload.completed), task_id, user_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return TaskResponse(
        id=task_id,
        user_id=user_id,
        title=payload.title,
        description=payload.description,
        completed=payload.completed,
    )


@router.delete("/{task_id}")
def delete_task(
    task_id: int,
    user_id: Annotated[int, Depends(get_current_user_id)],
    settings: Annotated[Settings, Depends(get_settings_dep)],
) -> dict[str, bool]:
    """Delete a task if owned by the authenticated user."""
    with get_connection(settings.db_path) as conn:
        cur = conn.execute(
            "DELETE FROM tasks WHERE id = ? AND user_id = ?",
            (task_id, user_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return {"deleted": True}
