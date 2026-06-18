from datetime import datetime

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.orm import Session

from .auth import (
    create_access_token,
    get_current_user,
    get_db,
    hash_password,
    oauth2_scheme,
    require_role,
    verify_password,
)
from .database import Base, engine
from .models import BlacklistedToken, Book, Loan, User
from .schemas import (
    BookCreate,
    BookRead,
    LoginRequest,
    LoanRead,
    OverviewResponse,
    TokenResponse,
    UserRead,
)

app = FastAPI(title="Library Management System API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    Base.metadata.create_all(bind=engine)
    db = Session(bind=engine)
    try:
        seed_data(db)
    finally:
        db.close()


def seed_data(db: Session) -> None:
    if not db.query(User).first():
        db.add_all(
            [
                User(
                    name="Admin User",
                    email="admin@library.com",
                    password_hash=hash_password("Admin123!"),
                    role="admin",
                ),
                User(
                    name="Student User",
                    email="student@library.com",
                    password_hash=hash_password("Student123!"),
                    role="student",
                ),
            ]
        )
        db.commit()

    if not db.query(Book).first():
        db.add_all(
            [
                Book(
                    title="Introduction to Python",
                    author="Guido Learning",
                    isbn="PY-1001",
                    description="A starter guide for Python programming.",
                    copies_total=4,
                    copies_available=4,
                ),
                Book(
                    title="Database Systems",
                    author="C. J. Data",
                    isbn="DB-2001",
                    description="Core concepts in relational database design.",
                    copies_total=3,
                    copies_available=3,
                ),
            ]
        )
        db.commit()


@app.get("/")
def health() -> dict[str, str]:
    return {"status": "Library API running"}


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")

    token, _, _ = create_access_token(user)
    return TokenResponse(access_token=token, user=user)


@app.post("/auth/logout")
def logout(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    payload = get_current_payload(token)
    jti = payload.get("jti")
    exp = payload.get("exp")
    if not jti or not exp:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    expires_at = datetime.utcfromtimestamp(exp)
    if not db.query(BlacklistedToken).filter(BlacklistedToken.jti == jti).first():
        db.add(
            BlacklistedToken(
                jti=jti,
                token=token,
                expires_at=expires_at,
            )
        )
        db.commit()
    return {"message": "Logged out successfully"}


@app.get("/auth/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@app.get("/books", response_model=list[BookRead])
def list_books(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return db.query(Book).order_by(Book.title.asc()).all()


@app.get("/loans/me", response_model=list[LoanRead])
def my_loans(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return (
        db.query(Loan)
        .filter(Loan.user_id == current_user.id)
        .order_by(Loan.borrowed_at.desc())
        .all()
    )


@app.post("/loans/borrow/{book_id}")
def borrow_book(book_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_role("student", "admin"))):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
    if book.copies_available <= 0:
        raise HTTPException(status_code=400, detail="No copies available")

    book.copies_available -= 1
    loan = Loan(user_id=current_user.id, book_id=book.id)
    db.add(loan)
    db.commit()
    db.refresh(loan)
    return {"message": "Book borrowed successfully", "loan_id": loan.id}


@app.post("/loans/{loan_id}/return")
def return_book(loan_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_role("student", "admin"))):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    if loan.returned_at:
        raise HTTPException(status_code=400, detail="Book already returned")
    if current_user.role != "admin" and loan.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed")

    loan.returned_at = datetime.utcnow()
    book = db.query(Book).filter(Book.id == loan.book_id).first()
    if book:
        book.copies_available += 1
    db.commit()
    return {"message": "Book returned successfully"}


@app.get("/admin/overview", response_model=OverviewResponse)
def admin_overview(db: Session = Depends(get_db), current_user: User = Depends(require_role("admin"))):
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_books = db.query(func.count(Book.id)).scalar() or 0
    available_books = db.query(func.sum(Book.copies_available)).scalar() or 0
    active_loans = db.query(func.count(Loan.id)).filter(Loan.returned_at.is_(None)).scalar() or 0
    admin_count = db.query(func.count(User.id)).filter(User.role == "admin").scalar() or 0
    student_count = db.query(func.count(User.id)).filter(User.role == "student").scalar() or 0
    return OverviewResponse(
        total_users=total_users,
        total_books=total_books,
        available_books=available_books,
        active_loans=active_loans,
        admin_count=admin_count,
        student_count=student_count,
    )


@app.get("/admin/users", response_model=list[UserRead])
def admin_users(db: Session = Depends(get_db), current_user: User = Depends(require_role("admin"))):
    return db.query(User).order_by(User.created_at.desc()).all()


@app.get("/admin/books", response_model=list[BookRead])
def admin_books(db: Session = Depends(get_db), current_user: User = Depends(require_role("admin"))):
    return db.query(Book).order_by(Book.created_at.desc()).all()


@app.post("/admin/books", response_model=BookRead, status_code=201)
def create_book(payload: BookCreate, db: Session = Depends(get_db), current_user: User = Depends(require_role("admin"))):
    existing = db.query(Book).filter(Book.isbn == payload.isbn).first()
    if existing:
        raise HTTPException(status_code=400, detail="ISBN already exists")

    book = Book(
        title=payload.title,
        author=payload.author,
        isbn=payload.isbn,
        description=payload.description,
        copies_total=payload.copies_total,
        copies_available=payload.copies_total,
    )
    db.add(book)
    db.commit()
    db.refresh(book)
    return book


@app.get("/admin/loans", response_model=list[LoanRead])
def admin_loans(db: Session = Depends(get_db), current_user: User = Depends(require_role("admin"))):
    return db.query(Loan).order_by(Loan.borrowed_at.desc()).all()


@app.get("/debug/session")
def debug_session() -> dict[str, str]:
    return {"message": "Use /auth/login to start a session"}


def get_current_payload(token: str) -> dict:
    from .auth import decode_token

    return decode_token(token)
