"""MCP server at /mcp/: lets AI tools read and change the board, authenticated with API tokens."""

import secrets
from collections.abc import Callable
from typing import Annotated

import anyio.to_thread
from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import Field, ValidationError
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app import db
from app.models import Board

server = MCPServer(
    "pm",
    instructions=(
        "Kanban board of the signed-in user. Columns are fixed (ids col-backlog, col-discovery, "
        "col-progress, col-review, col-done) and can be renamed. Call get_board first to see "
        "card and column ids."
    ),
)


def _username(ctx: Context) -> str:
    return ctx.request_context.request.state.username


def _update(ctx: Context, change: Callable[[dict], None]) -> dict:
    """Applies change to the board as a dict, validates and saves it, and returns the new board."""
    username = _username(ctx)
    data = db.get_board(username).model_dump()
    change(data)
    try:
        board = Board.model_validate(data)
    except ValidationError as exc:
        # A ToolError's message reaches the client, so the AI can correct itself.
        raise ToolError(str(exc)) from exc
    db.save_board(username, board, source="mcp")
    return board.model_dump()


def _column(data: dict, column_id: str) -> dict:
    for column in data["columns"]:
        if column["id"] == column_id:
            return column
    raise ToolError(f"Unknown column {column_id}")


def _card(data: dict, card_id: str) -> dict:
    if card_id not in data["cards"]:
        raise ToolError(f"Unknown card {card_id}")
    return data["cards"][card_id]


@server.tool()
def get_board(ctx: Context) -> dict:
    """Return the board: columns in order with their ordered cardIds, and cards by id."""
    return db.get_board(_username(ctx)).model_dump()


@server.tool()
def add_card(ctx: Context, column_id: str, title: str, details: str = "") -> dict:
    """Add a card at the bottom of a column. Returns the updated board."""

    def change(data: dict) -> None:
        card_id = f"card-{secrets.token_hex(6)}"
        data["cards"][card_id] = {"id": card_id, "title": title, "details": details}
        _column(data, column_id)["cardIds"].append(card_id)

    return _update(ctx, change)


@server.tool()
def edit_card(
    ctx: Context, card_id: str, title: str | None = None, details: str | None = None
) -> dict:
    """Change a card's title and/or details. Returns the updated board."""

    def change(data: dict) -> None:
        card = _card(data, card_id)
        if title is not None:
            card["title"] = title
        if details is not None:
            card["details"] = details

    return _update(ctx, change)


@server.tool()
def move_card(
    ctx: Context,
    card_id: str,
    column_id: str,
    position: Annotated[int, Field(ge=0)] | None = None,
) -> dict:
    """Move a card to a column, at a 0-based position (default: the bottom). Returns the updated board."""

    def change(data: dict) -> None:
        _card(data, card_id)
        for column in data["columns"]:
            if card_id in column["cardIds"]:
                column["cardIds"].remove(card_id)
        card_ids = _column(data, column_id)["cardIds"]
        card_ids.insert(len(card_ids) if position is None else position, card_id)

    return _update(ctx, change)


@server.tool()
def delete_card(ctx: Context, card_id: str) -> dict:
    """Delete a card. Returns the updated board."""

    def change(data: dict) -> None:
        _card(data, card_id)
        del data["cards"][card_id]
        for column in data["columns"]:
            if card_id in column["cardIds"]:
                column["cardIds"].remove(card_id)

    return _update(ctx, change)


@server.tool()
def rename_column(ctx: Context, column_id: str, title: str) -> dict:
    """Rename a column. Returns the updated board."""
    return _update(ctx, lambda data: _column(data, column_id).update(title=title))


class TokenAuth:
    """Rejects requests without a valid `Authorization: Bearer pm_...` token and records the
    token's user in the request state for the tools."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            header = dict(scope["headers"]).get(b"authorization", b"").decode()
            scheme, _, token = header.partition(" ")
            username = None
            if scheme.lower() == "bearer" and token:
                # sqlite is blocking: keep it off the event loop, like the sync tools.
                username = await anyio.to_thread.run_sync(db.user_for_token, token)
            if not username:
                response = JSONResponse(
                    {"detail": "Missing or invalid API token"},
                    status_code=401,
                    headers={"WWW-Authenticate": "Bearer"},
                )
                await response(scope, receive, send)
                return
            scope.setdefault("state", {})["username"] = username
        await self.app(scope, receive, send)


# Stateless JSON responses: every request stands alone, which suits tool calls.
mcp_app = TokenAuth(
    server.streamable_http_app(streamable_http_path="/", stateless_http=True, json_response=True)
)
