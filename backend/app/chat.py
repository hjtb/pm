from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app import ai, db
from app.auth import current_user
from app.models import Board

router = APIRouter(prefix="/api")


class ChatRequest(BaseModel):
    message: str
    history: list[ai.ChatMessage] = []


class ChatResponse(BaseModel):
    reply: str
    board: Board | None


@router.post("/chat")
def chat(request: ChatRequest, username: Annotated[str, Depends(current_user)]) -> ChatResponse:
    reply, board = ai.chat(db.get_board(username), request.history, request.message)
    if board is not None:
        db.save_board(username, board, source="ai")
    return ChatResponse(reply=reply, board=board)
