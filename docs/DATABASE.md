# Database

SQLite, accessed with Python's standard library `sqlite3`. Each user's board is stored as a single JSON document.

## Location

`DB_PATH` env var, default `data/app.db`. In Docker this is `/app/data/app.db` on the `pm-data` volume, so data survives container restarts. On startup the backend creates the file and tables if they do not exist.

## Tables

```sql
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
```

- `api_tokens` holds tokens for the MCP server. Only the sha256 of each token is stored (tokens are long random strings, so a fast hash is enough); the token itself is shown once on creation. Deleting a row revokes the token.
- `activity` records one row per board change (source `user`, `ai` or `mcp`). `save_board` diffs the stored board against the new one and writes the rows in the same transaction as the board.
- `users` holds accounts. `password_hash` is scrypt with a random 16-byte salt, stored as `salt:hash` in hex. It is nullable because databases from before accounts existed get the column added by `ALTER TABLE`; the demo account `user` / `password` is then given a hash. Signing up creates a row; the first board read seeds the default board.
- `boards.user_id` is `UNIQUE`, giving one board per user. Dropping that constraint is all that is needed for multiple boards later.
- `boards.data` holds the board JSON described in [board.schema.json](board.schema.json), the same shape as the frontend `BoardData` type.

## Why a JSON document

- The frontend already holds the board as one object, and saves it whole after each change.
- The AI (Part 9) receives the whole board and returns the whole updated board, so a single read and a single write cover every operation.
- No joins and no ordering columns to keep in sync; card order is the order of `cardIds`.

Trade-offs, acceptable for the MVP: no querying of individual cards in SQL, and concurrent saves to the same board are last write wins.

## First use

When a signed-in user has no `users` row, one is created. When they have no board, it is seeded with the five fixed columns (Backlog, Discovery, In Progress, Review, Done) and the eight sample cards from the current demo.

## Validation

Every board is validated with Pydantic before it is saved, whether it comes from the UI or the AI:

- Shape matches `board.schema.json`
- Exactly the five fixed column ids, in order (titles may change)
- Every id in a column's `cardIds` exists in `cards`
- Every card appears in exactly one column
- Each card's `id` matches its key in `cards`

Invalid boards are rejected with 422 and nothing is saved. The last three rules link parts of the document together, which JSON Schema cannot express; they are enforced in code.
