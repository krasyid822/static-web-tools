"""Pydantic request and response schemas."""

from pydantic import BaseModel, Field


class UserRegisterRequest(BaseModel):
    """Payload for user registration."""

    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=6, max_length=128)


class UserResponse(BaseModel):
    """Public user representation."""

    id: int
    email: str


class TokenResponse(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"


class TaskCreateRequest(BaseModel):
    """Payload for creating or updating a task."""

    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=1000)
    completed: bool = False


class TaskResponse(BaseModel):
    """Task representation returned by API."""

    id: int
    user_id: int
    title: str
    description: str
    completed: bool
