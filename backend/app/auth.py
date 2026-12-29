from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app import db

router = APIRouter(prefix="/api")


class Credentials(BaseModel):
    username: str = Field(max_length=32)
    password: str = Field(max_length=256)  # bounds the scrypt work per attempt


class SignUp(BaseModel):
    username: str = Field(pattern=r"^[a-zA-Z0-9_-]{3,32}$")
    password: str = Field(min_length=8, max_length=256)


def current_user(request: Request) -> str:
    username = request.session.get("username")
    # A signed cookie can outlive its user, e.g. after the database is reset.
    if not username or not db.user_exists(username):
        raise HTTPException(status_code=401, detail="Not signed in")
    return username


@router.post("/signup")
def signup(credentials: SignUp, request: Request):
    if not db.create_user(credentials.username, credentials.password):
        raise HTTPException(status_code=409, detail="Username is taken")
    request.session["username"] = credentials.username
    return {"username": credentials.username}


@router.post("/login")
def login(credentials: Credentials, request: Request):
    if not db.check_password(credentials.username, credentials.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    request.session["username"] = credentials.username
    return {"username": credentials.username}


@router.post("/logout")
def logout(request: Request):
    request.session.clear()
    return {"ok": True}


@router.get("/me")
def me(request: Request):
    return {"username": current_user(request)}
