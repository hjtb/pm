import os
import tempfile
from pathlib import Path

static_dir = Path(tempfile.mkdtemp())
(static_dir / "index.html").write_text("<!DOCTYPE html><title>Kanban Studio</title>")
os.environ["STATIC_DIR"] = str(static_dir)

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(autouse=True)
def db_path(tmp_path, monkeypatch):
    path = tmp_path / "data" / "app.db"
    monkeypatch.setenv("DB_PATH", str(path))
    return path


@pytest.fixture
def client():
    from app.main import app

    client = TestClient(app)
    client.post("/api/login", json={"username": "user", "password": "password"})
    return client
