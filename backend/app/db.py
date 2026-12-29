import hashlib
import hmac
import os
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path

from app.activity import Source, describe_changes
from app.models import DEFAULT_BOARD, Board

DEMO_USERNAME = "user"
DEMO_PASSWORD = "password"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS boards (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data       TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS activity (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    source     TEXT NOT NULL,
    summary    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS api_tokens (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    name       TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
"""


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}:{_scrypt(password, salt).hex()}"


def _verify(password: str, stored: str) -> bool:
    salt, digest = stored.split(":")
    return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)).hex(), digest)


_ready: set[Path] = set()


def _init(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    # Requests run in parallel threads: take the write lock before checking, so only
    # one connection adds the column or seeds the demo account.
    conn.execute("BEGIN IMMEDIATE")
    with conn:
        columns = [row[1] for row in conn.execute("PRAGMA table_info(users)")]
        if "password_hash" not in columns:
            # Databases created before accounts existed.
            conn.execute("ALTER TABLE users ADD COLUMN password_hash TEXT")
        row = conn.execute(
            "SELECT password_hash FROM users WHERE username = ?", (DEMO_USERNAME,)
        ).fetchone()
        if not row or not row[0]:
            conn.execute(
                """
                INSERT INTO users (username, password_hash) VALUES (?, ?)
                ON CONFLICT (username) DO UPDATE SET password_hash = excluded.password_hash
                """,
                (DEMO_USERNAME, hash_password(DEMO_PASSWORD)),
            )


def connect() -> sqlite3.Connection:
    path = Path(os.environ.get("DB_PATH", "data/app.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    if path not in _ready:  # once per database file, not on every request
        _init(conn)
        _ready.add(path)
    return conn

def create_user(username: str, password: str) -> bool:
    """Returns False if the username is taken."""
    with closing(connect()) as conn, conn:
        try:
            conn.execute(
                "INSERT INTO users (username, password_hash) VALUES (?, ?)",
                (username, hash_password(password)),
            )
        except sqlite3.IntegrityError:
            return False
    return True


def check_password(username: str, password: str) -> bool:
    with closing(connect()) as conn:
        row = conn.execute(
            "SELECT password_hash FROM users WHERE username = ?", (username,)
        ).fetchone()
    return bool(row and row[0]) and _verify(password, row[0])


def user_exists(username: str) -> bool:
    with closing(connect()) as conn:
        return conn.execute("SELECT 1 FROM users WHERE username = ?", (username,)).fetchone() is not None


def _user_id(conn: sqlite3.Connection, username: str) -> int:
    return conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()[0]


def _save(conn: sqlite3.Connection, user_id: int, board: Board) -> None:
    conn.execute(
        """
        INSERT INTO boards (user_id, data) VALUES (?, ?)
        ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP
        """,
        (user_id, board.model_dump_json()),
    )


def _load(conn: sqlite3.Connection, user_id: int) -> Board | None:
    row = conn.execute("SELECT data FROM boards WHERE user_id = ?", (user_id,)).fetchone()
    return Board.model_validate_json(row[0]) if row else None


def get_board(username: str) -> Board:
    with closing(connect()) as conn, conn:
        user_id = _user_id(conn, username)
        board = _load(conn, user_id)
        if board:
            return board
        _save(conn, user_id, DEFAULT_BOARD)
        return DEFAULT_BOARD


def save_board(username: str, board: Board, source: Source = "user") -> Board:
    """Saves the board and records one activity entry per change, in one transaction."""
    with closing(connect()) as conn, conn:
        conn.execute("BEGIN IMMEDIATE")  # so a parallel save cannot change the board mid-diff
        user_id = _user_id(conn, username)
        old = _load(conn, user_id) or DEFAULT_BOARD
        conn.executemany(
            "INSERT INTO activity (user_id, source, summary) VALUES (?, ?, ?)",
            [(user_id, source, summary) for summary in describe_changes(old, board)],
        )
        _save(conn, user_id, board)
    return board


def get_activity(username: str, limit: int = 50) -> list[dict]:
    with closing(connect()) as conn:
        rows = conn.execute(
            """
            SELECT created_at, source, summary FROM activity
            WHERE user_id = ? ORDER BY id DESC LIMIT ?
            """,
            (_user_id(conn, username), limit),
        ).fetchall()
    return [{"created_at": row[0], "source": row[1], "summary": row[2]} for row in rows]

def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_token(username: str, name: str) -> dict:
    """Returns the token record including the token itself, which is not stored."""
    token = "pm_" + secrets.token_urlsafe(32)
    with closing(connect()) as conn, conn:
        cursor = conn.execute(
            "INSERT INTO api_tokens (user_id, name, token_hash) VALUES (?, ?, ?)",
            (_user_id(conn, username), name, _token_hash(token)),
        )
        created_at = conn.execute(
            "SELECT created_at FROM api_tokens WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()[0]
    return {"id": cursor.lastrowid, "name": name, "created_at": created_at, "token": token}


def list_tokens(username: str) -> list[dict]:
    with closing(connect()) as conn:
        rows = conn.execute(
            "SELECT id, name, created_at FROM api_tokens WHERE user_id = ? ORDER BY id",
            (_user_id(conn, username),),
        ).fetchall()
    return [{"id": row[0], "name": row[1], "created_at": row[2]} for row in rows]


def delete_token(username: str, token_id: int) -> bool:
    """Returns False if the user has no such token."""
    with closing(connect()) as conn, conn:
        cursor = conn.execute(
            "DELETE FROM api_tokens WHERE id = ? AND user_id = ?",
            (token_id, _user_id(conn, username)),
        )
    return cursor.rowcount == 1


def user_for_token(token: str) -> str | None:
    with closing(connect()) as conn:
        row = conn.execute(
            """
            SELECT users.username FROM api_tokens JOIN users ON users.id = api_tokens.user_id
            WHERE api_tokens.token_hash = ?
            """,
            (_token_hash(token),),
        ).fetchone()
    return row[0] if row else None
