"""Authentication endpoints and current-user dependency."""

import sqlite3
from typing import Annotated

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from app.config import Settings
from app.database import get_connection
from app.models import TokenResponse, UserRegisterRequest, UserResponse
from app.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def get_settings_dep(request: Request) -> Settings:
    """Retrieve application settings from FastAPI app state."""
    return request.app.state.settings


def get_current_user_id(
    settings: Annotated[Settings, Depends(get_settings_dep)],
    authorization: Annotated[str | None, Header()] = None,
) -> int:
    """Extract and validate the authenticated user's ID from Bearer JWT."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid token")
    token = authorization.split(" ", 1)[1]
    try:
        return decode_access_token(token, settings.jwt_secret, settings.jwt_algorithm)
    except (jwt.InvalidTokenError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterRequest, settings: Annotated[Settings, Depends(get_settings_dep)]) -> UserResponse:
    """Register a new user with PBKDF2-hashed password."""
    password_hash = hash_password(payload.password)
    with get_connection(settings.db_path) as conn:
        try:
            cur = conn.execute(
                "INSERT INTO users (email, password_hash) VALUES (?, ?)",
                (payload.email, password_hash),
            )
            conn.commit()
            user_id = cur.lastrowid
        except sqlite3.IntegrityError as exc:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered") from exc
    return UserResponse(id=int(user_id), email=payload.email)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserRegisterRequest, settings: Annotated[Settings, Depends(get_settings_dep)]) -> TokenResponse:
    """Authenticate user credentials and issue a signed JWT."""
    with get_connection(settings.db_path) as conn:
        row = conn.execute(
            "SELECT id, password_hash FROM users WHERE email = ?",
            (payload.email,),
        ).fetchone()
    if row is None or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    token = create_access_token(
        user_id=int(row["id"]),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        exp_minutes=settings.jwt_exp_minutes,
    )
    return TokenResponse(access_token=token)
