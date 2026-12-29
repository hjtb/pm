from fastapi.testclient import TestClient

from app.main import app


def login(client, password="password"):
    return client.post("/api/login", json={"username": "user", "password": password})


def test_me_requires_login():
    client = TestClient(app)
    assert client.get("/api/me").status_code == 401


def test_login_success():
    client = TestClient(app)
    response = login(client)
    assert response.status_code == 200
    assert response.json() == {"username": "user"}
    assert client.get("/api/me").json() == {"username": "user"}


def test_login_wrong_password():
    client = TestClient(app)
    assert login(client, password="wrong").status_code == 401
    assert client.get("/api/me").status_code == 401


def test_login_wrong_username():
    client = TestClient(app)
    response = client.post("/api/login", json={"username": "other", "password": "password"})
    assert response.status_code == 401


def signup(client, username="alice", password="secret-pass"):
    return client.post("/api/signup", json={"username": username, "password": password})


def test_signup_signs_in_and_allows_login():
    client = TestClient(app)
    response = signup(client)
    assert response.status_code == 200
    assert client.get("/api/me").json() == {"username": "alice"}

    other = TestClient(app)
    response = other.post("/api/login", json={"username": "alice", "password": "secret-pass"})
    assert response.status_code == 200


def test_signup_duplicate_username():
    assert signup(TestClient(app)).status_code == 200
    assert signup(TestClient(app)).status_code == 409
    assert signup(TestClient(app), username="user").status_code == 409


def test_signup_validation():
    client = TestClient(app)
    assert signup(client, username="ab").status_code == 422
    assert signup(client, username="bad name").status_code == 422
    assert signup(client, password="short").status_code == 422
    assert client.get("/api/me").status_code == 401


def test_users_have_separate_boards():
    alice = TestClient(app)
    signup(alice)
    board = alice.get("/api/board").json()
    board["columns"][0]["title"] = "Alice backlog"
    assert alice.put("/api/board", json=board).status_code == 200

    demo = TestClient(app)
    login(demo)
    assert demo.get("/api/board").json()["columns"][0]["title"] == "Backlog"
    assert alice.get("/api/board").json()["columns"][0]["title"] == "Alice backlog"


def test_existing_database_gets_password_column(db_path):
    import sqlite3

    db_path.parent.mkdir(parents=True)
    conn = sqlite3.connect(db_path)
    conn.execute(
        "CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE,"
        " created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    )
    conn.execute("INSERT INTO users (username) VALUES ('user')")
    conn.commit()
    conn.close()

    # Parallel first requests must not both try to add the column.
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda _: login(TestClient(app)).status_code, range(8)))
    assert codes == [200] * 8


def test_session_for_missing_user_is_signed_out(tmp_path, monkeypatch):
    # A still-valid cookie after the database was reset (SESSION_SECRET is fixed).
    client = TestClient(app)
    signup(client)
    monkeypatch.setenv("DB_PATH", str(tmp_path / "fresh" / "app.db"))
    assert client.get("/api/board").status_code == 401
    assert client.get("/api/me").status_code == 401


def test_login_password_length_is_limited():
    client = TestClient(app)
    response = client.post("/api/login", json={"username": "user", "password": "x" * 257})
    assert response.status_code == 422


def test_logout_clears_session():
    client = TestClient(app)
    login(client)
    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401
