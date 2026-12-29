from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import db
from app.auth import current_user

router = APIRouter(prefix="/api")

User = Annotated[str, Depends(current_user)]


class NewToken(BaseModel):
    name: str = Field(min_length=1, max_length=64)


@router.get("/tokens")
def read_tokens(username: User) -> list[dict]:
    return db.list_tokens(username)


@router.post("/tokens")
def create_token(new: NewToken, username: User) -> dict:
    return db.create_token(username, new.name.strip() or "Token")


@router.delete("/tokens/{token_id}")
def delete_token(token_id: int, username: User):
    if not db.delete_token(username, token_id):
        raise HTTPException(status_code=404, detail="Token not found")
    return {"ok": True}
