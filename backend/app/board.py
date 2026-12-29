from typing import Annotated

from fastapi import APIRouter, Depends

from app import db
from app.auth import current_user
from app.models import Board

router = APIRouter(prefix="/api")

User = Annotated[str, Depends(current_user)]


@router.get("/board")
def read_board(username: User) -> Board:
    return db.get_board(username)


@router.put("/board")
def write_board(board: Board, username: User) -> Board:
    return db.save_board(username, board)


@router.get("/activity")
def read_activity(username: User) -> list[dict]:
    return db.get_activity(username)
