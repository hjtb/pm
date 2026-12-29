import json
from contextlib import asynccontextmanager

import httpx2
import pytest
from mcp.client import Client
from mcp.client.streamable_http import streamable_http_client

from app import db
from app.main import app

# The MCP transport only accepts localhost hosts with a port (DNS rebinding protection).
BASE_URL = "http://localhost:8000"

pytestmark = pytest.mark.anyio


@pytest.fixture(scope="session")
def anyio_backend():
    return "asyncio"


@pytest.fixture(scope="session", autouse=True)
async def running_app(anyio_backend):
    # The MCP session manager can only run once per process, as in production.
    async with app.router.lifespan_context(app):
        yield


@pytest.fixture
def token():
    db.connect().close()
    return db.create_token("user", "test")["token"]


def http_client(headers: dict | None = None) -> httpx2.AsyncClient:
    return httpx2.AsyncClient(
        transport=httpx2.ASGITransport(app=app), base_url=BASE_URL, headers=headers
    )


@asynccontextmanager
async def mcp(token: str):
    http = http_client({"Authorization": f"Bearer {token}"})
    async with Client(streamable_http_client(f"{BASE_URL}/mcp/", http_client=http)) as client:
        yield client


async def call(client: Client, tool: str, **arguments) -> dict:
    result = await client.call_tool(tool, arguments)
    assert not result.is_error, result.content[0].text
    return json.loads(result.content[0].text)


async def test_lists_tools(token):
    async with mcp(token) as client:
        tools = await client.list_tools()
    assert {tool.name for tool in tools.tools} == {
        "get_board",
        "add_card",
        "edit_card",
        "move_card",
        "delete_card",
        "rename_column",
    }


async def test_tools_change_and_save_the_board(token):
    async with mcp(token) as client:
        board = await call(client, "get_board")
        assert board["columns"][0]["cardIds"] == ["card-1", "card-2"]

        board = await call(client, "add_card", column_id="col-review", title="From MCP", details="d")
        new_id = board["columns"][3]["cardIds"][-1]
        assert board["cards"][new_id] == {"id": new_id, "title": "From MCP", "details": "d"}

        board = await call(client, "edit_card", card_id=new_id, title="Renamed")
        assert board["cards"][new_id]["title"] == "Renamed"
        assert board["cards"][new_id]["details"] == "d"

        board = await call(client, "move_card", card_id=new_id, column_id="col-backlog", position=0)
        assert board["columns"][0]["cardIds"] == [new_id, "card-1", "card-2"]
        assert new_id not in board["columns"][3]["cardIds"]

        board = await call(client, "move_card", card_id="card-1", column_id="col-done")
        assert board["columns"][4]["cardIds"][-1] == "card-1"

        board = await call(client, "delete_card", card_id=new_id)
        assert new_id not in board["cards"]

        board = await call(client, "rename_column", column_id="col-done", title="Shipped")
        assert board["columns"][4]["title"] == "Shipped"

    assert db.get_board("user").model_dump() == board
    entries = db.get_activity("user")
    assert {entry["source"] for entry in entries} == {"mcp"}
    assert entries[0]["summary"] == 'Renamed column "Done" to "Shipped"'


async def test_errors_are_reported_to_the_client(token):
    async with mcp(token) as client:
        result = await client.call_tool("delete_card", {"card_id": "nope"})
        assert result.is_error
        assert "Unknown card nope" in result.content[0].text

        result = await client.call_tool("rename_column", {"column_id": "col-x", "title": "X"})
        assert "Unknown column col-x" in result.content[0].text

        result = await client.call_tool("edit_card", {"card_id": "card-1", "title": ""})
        assert result.is_error
        assert "title" in result.content[0].text

    assert db.get_board("user").cards["card-1"].title == "Align roadmap themes"


async def test_bad_token_rejected(token):
    for headers in [{}, {"Authorization": "Bearer pm_wrong"}, {"Authorization": token}]:
        response = await http_client(headers).post("/mcp/", json={})
        assert response.status_code == 401


async def test_revoked_token_rejected(token):
    for entry in db.list_tokens("user"):
        db.delete_token("user", entry["id"])
    response = await http_client({"Authorization": f"Bearer {token}"}).post("/mcp/", json={})
    assert response.status_code == 401


async def test_tokens_act_as_their_own_user(token):
    db.create_user("alice", "secret-pass")
    alice_token = db.create_token("alice", "alice")["token"]
    async with mcp(alice_token) as client:
        await call(client, "rename_column", column_id="col-backlog", title="Alice")
    assert db.get_board("alice").columns[0].title == "Alice"
    assert db.get_board("user").columns[0].title == "Backlog"
