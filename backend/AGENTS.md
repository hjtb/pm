# Backend

Python FastAPI app, managed with uv.

## Structure

- `app/main.py` - FastAPI app; API routes under `/api`; static site mounted at `/` from `STATIC_DIR` (default `backend/static/`, gitignored). In Docker this holds the built frontend
- `app/auth.py` - sign up (username `^[a-zA-Z0-9_-]{3,32}$`, password 8-256 chars) and sign in against the database (login input capped: username 32, password 256 chars, to bound scrypt work); the username is stored in a signed session cookie; `current_user` also checks the user still exists (`db.user_exists`), so a cookie that outlived a database reset gets 401 (`SessionMiddleware`, secret from `SESSION_SECRET` or random at startup); `current_user` dependency for protected routes
- `app/models.py` - Pydantic `Card`, `Column`, `Board` with consistency validation (fixed column ids in order, every card in exactly one column, keys match ids); `DEFAULT_BOARD` seed
- `app/db.py` - SQLite via `sqlite3`; file at `DB_PATH` (default `data/app.db`); on the first connect to each database file (`_ready` set), under a write lock (`BEGIN IMMEDIATE`, as requests run in parallel threads): creates missing tables, adds `users.password_hash` to older databases, and seeds the demo account `user` / `password` if it has no hash. `hash_password` (scrypt, random 16-byte salt, stored as `salt:hash` hex), `create_user` (False if taken), `check_password`, `get_board` (seeds the default board on first read), `save_board(username, board, source)` (under a write lock, diffs against the stored board with `activity.describe_changes` and inserts one `activity` row per change in the same transaction; `source` is `user`, `ai` or `mcp`), `get_activity` (latest 50, newest first). API tokens: `create_token` (`pm_` + random, returns the token once and stores only its sha256), `list_tokens`, `delete_token` (own tokens only), `user_for_token`. See `docs/DATABASE.md`
- `app/board.py` - board routes
- `app/activity.py` - `describe_changes(old, new)` returns one summary per change: column renamed, card added, edited (title or details), moved between columns, deleted. Reordering within a column is not logged
- `app/mcp_server.py` - MCP server (`mcp` SDK 2.x `MCPServer`) mounted at `/mcp` in `main.py`, stateless Streamable HTTP with JSON responses. `TokenAuth` (ASGI wrapper; looks the token up in a worker thread) returns 401 unless `Authorization: Bearer <token>` matches `db.user_for_token`, and puts the username in the request state; tools read it with `ctx.request_context.request.state.username`. Tools `get_board`, `add_card`, `edit_card`, `move_card`, `delete_card`, `rename_column` change the board as a dict in `_update`, validate it with `Board` and save with `db.save_board(..., source="mcp")`. Failures raise `ToolError`, whose message reaches the client (other exceptions are hidden as crashes). The SDK's DNS rebinding protection only accepts localhost hosts with a port. `main.py`'s lifespan runs `server.session_manager`, which can start only once per process. See `docs/MCP.md`
- `app/tokens.py` - `/api/tokens` routes (session auth)
- `app/ai.py` - OpenRouter client (OpenAI SDK, `OPENROUTER_API_KEY`); model from `OPENROUTER_MODEL`, default `nvidia/nemotron-3.5-super-vl:free` (free, rate limited by OpenRouter). `complete(messages)` returns plain text. `chat(board, history, message)` sends the system prompt with the board, the history and the message, requesting strict structured output `{reply, board | null}` with `provider.require_parameters` so OpenRouter only routes to providers that support it. The AI sees and returns a nested board (columns containing card lists, since strict schemas cannot express the `cards` dict); `to_ai_board` / `from_ai_board` convert, and `from_ai_board` applies the normal `Board` validation. An invalid AI board is not applied and a note is added to the reply. If the OpenRouter call fails or its output cannot be parsed, the error is logged and `FAILED_REPLY` is returned with no board, so `/api/chat` does not return 500
- `app/chat.py` - chat route; saves the AI's board when it returns one
- `tests/` - pytest tests using FastAPI's `TestClient`; `conftest.py` points `STATIC_DIR` at a temporary folder, gives each test its own `DB_PATH`, and provides a signed-in `client` fixture

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/signup` - `{username, password}`; creates the user and signs them in; 409 if the username is taken, 422 if invalid
- `POST /api/login` - `{username, password}`; 401 on bad credentials
- `POST /api/logout` - clears the session
- `GET /api/me` - `{username}` or 401
- `GET /api/board` - the signed-in user's board (401 if signed out)
- `PUT /api/board` - replace the whole board; 422 if invalid, 401 if signed out; records activity with source `user`
- `GET /api/tokens` - `[{id, name, created_at}]` for the signed-in user
- `POST /api/tokens` - `{name}` (1-64 chars) returns `{id, name, created_at, token}`; the token is shown only here
- `DELETE /api/tokens/{id}` - revoke; 404 if not the user's token
- `POST /mcp/` - MCP server (bearer token; see `docs/MCP.md`)
- `GET /api/activity` - latest 50 entries `[{created_at (UTC ISO, ends in Z), source, summary}]`, newest first
- `POST /api/chat` - `{message, history: [{role: user|assistant, content}]}` returns `{reply, board | null}`; `board` is the saved board when the AI changed it (activity source `ai`)

## Commands

- `uv sync` - install dependencies
- `uv run pytest` - run tests (no network calls; tests marked `live` are skipped)
- `uv run --env-file ../.env pytest -m live` - run the live OpenRouter tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000 (copy `frontend/out` to `backend/static` first)

In Docker, the app runs from `/app` with the same layout.
