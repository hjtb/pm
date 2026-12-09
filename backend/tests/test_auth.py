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


def test_logout_clears_session():
    client = TestClient(app)
    login(client)
    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401
