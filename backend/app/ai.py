import logging
import os
from typing import Literal

from openai import OpenAI, OpenAIError
from pydantic import BaseModel, ConfigDict, ValidationError

from app.models import Board

logger = logging.getLogger(__name__)

FAILED_REPLY = "Sorry, I could not get an answer from the AI. Please try again."

MODEL = os.environ.get("OPENROUTER_MODEL", "nvidia/nemotron-3.5-super-vl:free")

SYSTEM_PROMPT = """You are the assistant in a Kanban board app. You help the user manage their board.

You can create, edit, move and delete cards, and rename columns. You cannot add, remove or reorder columns; column ids never change.

The current board is below. Each column lists its cards in order, top to bottom.
To change the board, return the complete updated board in "board". To leave it unchanged, return null.
Keep existing card ids. For a new card, use a new unique id such as "card-" followed by a short random string.
Always give a short, friendly reply in "reply" describing what you did or answering the question.

Current board:
"""


def client() -> OpenAI:
    return OpenAI(base_url="https://openrouter.ai/api/v1", api_key=os.environ["OPENROUTER_API_KEY"])


def complete(messages: list[dict]) -> str:
    response = client().chat.completions.create(model=MODEL, messages=messages)
    return response.choices[0].message.content


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class AICard(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    title: str
    details: str


class AIColumn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    title: str
    cards: list[AICard]


class AIBoard(BaseModel):
    model_config = ConfigDict(extra="forbid")

    columns: list[AIColumn]


class AIResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reply: str
    board: AIBoard | None


def to_ai_board(board: Board) -> AIBoard:
    return AIBoard(
        columns=[
            AIColumn(
                id=column.id,
                title=column.title,
                cards=[AICard(**board.cards[card_id].model_dump()) for card_id in column.cardIds],
            )
            for column in board.columns
        ]
    )


def from_ai_board(ai_board: AIBoard) -> Board:
    return Board.model_validate(
        {
            "columns": [
                {"id": column.id, "title": column.title, "cardIds": [card.id for card in column.cards]}
                for column in ai_board.columns
            ],
            "cards": {card.id: card.model_dump() for column in ai_board.columns for card in column.cards},
        }
    )


def build_messages(board: Board, history: list[ChatMessage], message: str) -> list[dict]:
    return [
        {"role": "system", "content": SYSTEM_PROMPT + to_ai_board(board).model_dump_json()},
        *[m.model_dump() for m in history],
        {"role": "user", "content": message},
    ]


def chat(board: Board, history: list[ChatMessage], message: str) -> tuple[str, Board | None]:
    """Ask the AI; return its reply and the updated board, or None if unchanged or invalid."""
    try:
        response = client().chat.completions.create(
            model=MODEL,
            messages=build_messages(board, history, message),
            response_format={
                "type": "json_schema",
                "json_schema": {"name": "response", "strict": True, "schema": AIResponse.model_json_schema()},
            },
            extra_body={"provider": {"require_parameters": True}},
        )
        result = AIResponse.model_validate_json(response.choices[0].message.content)
    except (OpenAIError, ValidationError):
        logger.exception("AI request failed")
        return FAILED_REPLY, None
    if result.board is None:
        return result.reply, None
    try:
        return result.reply, from_ai_board(result.board)
    except ValidationError:
        return result.reply + "\n\nI could not apply that change to the board.", None
