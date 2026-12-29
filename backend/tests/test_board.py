import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app
from app.models import DEFAULT_BOARD


def board_json():
    return DEFAULT_BOARD.model_dump()


def test_database_created_when_missing(db_path):
    from fastapi.testclient import TestClient

    from app.main import app

    assert not db_path.exists()
    TestClient(app).post("/api/login", json={"username": "user", "password": "password"})
    assert db_path.exists()
    tables = {row[0] for row in sqlite3.connect(db_path).execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"users", "boards"} <= tables


def test_first_read_returns_default_board(client):
    response = client.get("/api/board")
    assert response.status_code == 200
    assert response.json() == board_json()


def test_save_and_read_back(client):
    board = board_json()
    board["columns"][0]["title"] = "Ideas"
    board["cards"]["card-1"]["title"] = "Edited"
    board["columns"][0]["cardIds"].remove("card-1")
    board["columns"][4]["cardIds"].append("card-1")

    response = client.put("/api/board", json=board)
    assert response.status_code == 200
    assert response.json() == board
    assert client.get("/api/board").json() == board


def test_add_and_delete_cards(client):
    board = board_json()
    board["cards"]["card-new"] = {"id": "card-new", "title": "New", "details": ""}
    board["columns"][1]["cardIds"].append("card-new")
    del board["cards"]["card-8"]
    board["columns"][4]["cardIds"].remove("card-8")

    assert client.put("/api/board", json=board).status_code == 200
    assert client.get("/api/board").json() == board


def test_boards_isolated_per_user(client):
    other = DEFAULT_BOARD.model_copy(deep=True)
    other.columns[0].title = "Other user's backlog"
    db.create_user("other", "other-password")
    db.save_board("other", other)

    assert client.get("/api/board").json() == board_json()
    assert db.get_board("other").columns[0].title == "Other user's backlog"


def test_one_board_row_per_user(client, db_path):
    client.get("/api/board")
    client.put("/api/board", json=board_json())
    client.put("/api/board", json=board_json())
    count = sqlite3.connect(db_path).execute("SELECT COUNT(*) FROM boards").fetchone()[0]
    assert count == 1


def unknown_card(board):
    board["columns"][0]["cardIds"].append("card-missing")


def card_in_two_columns(board):
    board["columns"][1]["cardIds"].append("card-1")


def card_in_no_column(board):
    board["columns"][0]["cardIds"].remove("card-1")


def missing_column(board):
    board["columns"].pop()


def extra_column(board):
    board["columns"].append({"id": "col-extra", "title": "Extra", "cardIds": []})


def reordered_columns(board):
    board["columns"].reverse()


def mismatched_card_key(board):
    board["cards"]["card-1"]["id"] = "card-99"


def empty_column_title(board):
    board["columns"][0]["title"] = ""


def extra_field(board):
    board["cards"]["card-1"]["color"] = "red"


@pytest.mark.parametrize(
    "corrupt",
    [
        unknown_card,
        card_in_two_columns,
        card_in_no_column,
        missing_column,
        extra_column,
        reordered_columns,
        mismatched_card_key,
        empty_column_title,
        extra_field,
    ],
)
def test_invalid_board_rejected(client, corrupt):
    board = board_json()
    corrupt(board)
    assert client.put("/api/board", json=board).status_code == 422
    assert client.get("/api/board").json() == board_json()


def test_requires_login():
    client = TestClient(app)
    assert client.get("/api/board").status_code == 401
    assert client.put("/api/board", json=board_json()).status_code == 401
