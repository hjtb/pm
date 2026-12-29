import sqlite3

from fastapi.testclient import TestClient

from app import db
from app.main import app


def test_create_shows_token_once_and_lists_without_it(client, db_path):
    created = client.post("/api/tokens", json={"name": "Claude Code"}).json()
    assert created["name"] == "Claude Code"
    assert created["token"].startswith("pm_")
    assert db.user_for_token(created["token"]) == "user"

    listed = client.get("/api/tokens").json()
    assert listed == [{"id": created["id"], "name": "Claude Code", "created_at": created["created_at"]}]

    stored = sqlite3.connect(db_path).execute("SELECT token_hash FROM api_tokens").fetchone()[0]
    assert created["token"] not in stored


def test_revoked_token_stops_working(client):
    created = client.post("/api/tokens", json={"name": "Temp"}).json()
    assert client.delete(f"/api/tokens/{created['id']}").status_code == 200
    assert client.get("/api/tokens").json() == []
    assert db.user_for_token(created["token"]) is None


def test_unknown_token():
    assert db.user_for_token("pm_not-a-token") is None


def test_cannot_revoke_another_users_token(client):
    created = client.post("/api/tokens", json={"name": "Mine"}).json()

    other = TestClient(app)
    other.post("/api/signup", json={"username": "alice", "password": "secret-pass"})
    assert other.get("/api/tokens").json() == []
    assert other.delete(f"/api/tokens/{created['id']}").status_code == 404
    assert db.user_for_token(created["token"]) == "user"


def test_name_validation(client):
    assert client.post("/api/tokens", json={"name": ""}).status_code == 422
    assert client.post("/api/tokens", json={"name": "x" * 65}).status_code == 422


def test_tokens_require_login():
    client = TestClient(app)
    assert client.get("/api/tokens").status_code == 401
    assert client.post("/api/tokens", json={"name": "x"}).status_code == 401
    assert client.delete("/api/tokens/1").status_code == 401
