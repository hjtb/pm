from app import ai
from app.activity import describe_changes
from app.models import DEFAULT_BOARD, Board, Card


def copy() -> Board:
    return DEFAULT_BOARD.model_copy(deep=True)


def test_no_changes():
    assert describe_changes(DEFAULT_BOARD, copy()) == []


def test_reorder_within_column_is_not_logged():
    board = copy()
    board.columns[0].cardIds.reverse()
    assert describe_changes(DEFAULT_BOARD, board) == []


def test_each_kind_of_change():
    board = copy()
    board.columns[4].title = "Shipped"
    board.cards["card-new"] = Card(id="card-new", title="New card", details="")
    board.columns[0].cardIds.append("card-new")
    board.cards["card-2"].details = "Changed"
    board.columns[0].cardIds.remove("card-1")
    board.columns[3].cardIds.append("card-1")
    del board.cards["card-7"]
    board.columns[4].cardIds.remove("card-7")

    assert describe_changes(DEFAULT_BOARD, board) == [
        'Renamed column "Done" to "Shipped"',
        'Moved card "Align roadmap themes" from Backlog to Review',
        'Edited card "Gather customer signals"',
        'Added card "New card" to Backlog',
        'Deleted card "Ship marketing page" from Done',
    ]


def test_endpoint_lists_newest_first(client):
    board = copy()
    board.columns[4].title = "Shipped"
    client.put("/api/board", json=board.model_dump())
    board.columns[0].title = "Ideas"
    client.put("/api/board", json=board.model_dump())

    entries = client.get("/api/activity").json()
    assert [entry["summary"] for entry in entries] == [
        'Renamed column "Backlog" to "Ideas"',
        'Renamed column "Done" to "Shipped"',
    ]
    assert entries[0]["source"] == "user"
    assert entries[0]["created_at"].endswith("Z")


def test_ai_changes_are_logged_as_ai(client, monkeypatch):
    board = copy()
    board.columns[1].title = "Research"
    monkeypatch.setattr(ai, "chat", lambda *args: ("Renamed it.", board))
    client.post("/api/chat", json={"message": "Rename Discovery"})

    entry = client.get("/api/activity").json()[0]
    assert entry == {
        "created_at": entry["created_at"],
        "source": "ai",
        "summary": 'Renamed column "Discovery" to "Research"',
    }


def test_endpoint_limits_to_50(client):
    board = copy()
    for index in range(55):
        board.columns[0].title = f"Backlog {index}"
        client.put("/api/board", json=board.model_dump())
    assert len(client.get("/api/activity").json()) == 50


def test_activity_requires_login():
    from fastapi.testclient import TestClient

    from app.main import app

    assert TestClient(app).get("/api/activity").status_code == 401


def test_activity_is_per_user(client):
    from fastapi.testclient import TestClient

    from app.main import app

    board = copy()
    board.columns[0].title = "Ideas"
    client.put("/api/board", json=board.model_dump())

    other = TestClient(app)
    other.post("/api/signup", json={"username": "alice", "password": "secret-pass"})
    assert other.get("/api/activity").json() == []
