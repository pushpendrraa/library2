from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    role: str = Field(default="student", pattern="^(admin|student)$")


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: str
    created_at: datetime


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class BookCreate(BaseModel):
    title: str
    author: str
    isbn: str
    description: str | None = None
    copies_total: int = Field(default=1, ge=1)


class BookRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    author: str
    isbn: str
    description: str | None
    copies_total: int
    copies_available: int
    created_at: datetime


class LoanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    borrowed_at: datetime
    returned_at: datetime | None
    user: UserRead
    book: BookRead


class OverviewResponse(BaseModel):
    total_users: int
    total_books: int
    available_books: int
    active_loans: int
    admin_count: int
    student_count: int
