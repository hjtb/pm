import os
import sqlite3
from contextlib import closing
from pathlib import Path

from app.models import DEFAULT_BOARD, Board

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY,
    username   TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS boards (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data       TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""


def connect() -> sqlite3.Connection:
    path = Path(os.environ.get("DB_PATH", "data/app.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.executescript(SCHEMA)
    return conn


def _user_id(conn: sqlite3.Connection, username: str) -> int:
    conn.execute("INSERT OR IGNORE INTO users (username) VALUES (?)", (username,))
    return conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()[0]


def _save(conn: sqlite3.Connection, user_id: int, board: Board) -> None:
    conn.execute(
        """
        INSERT INTO boards (user_id, data) VALUES (?, ?)
        ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP
        """,
        (user_id, board.model_dump_json()),
    )


def get_board(username: str) -> Board:
    with closing(connect()) as conn, conn:
        user_id = _user_id(conn, username)
        row = conn.execute("SELECT data FROM boards WHERE user_id = ?", (user_id,)).fetchone()
        if row:
            return Board.model_validate_json(row[0])
        _save(conn, user_id, DEFAULT_BOARD)
        return DEFAULT_BOARD


def save_board(username: str, board: Board) -> Board:
    with closing(connect()) as conn, conn:
        _save(conn, _user_id(conn, username), board)
    return board
