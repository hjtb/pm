# Backend

Python FastAPI app, managed with uv.

## Structure

- `app/main.py` - FastAPI app; API routes under `/api`; static site mounted at `/` from `STATIC_DIR` (default `backend/static/`, gitignored). In Docker this holds the built frontend
- `app/auth.py` - hardcoded sign in (`user` / `password`) stored in a signed session cookie (`SessionMiddleware`, secret from `SESSION_SECRET` or random at startup); `current_user` dependency for protected routes
- `app/models.py` - Pydantic `Card`, `Column`, `Board` with consistency validation (fixed column ids in order, every card in exactly one column, keys match ids); `DEFAULT_BOARD` seed
- `app/db.py` - SQLite via `sqlite3`; file at `DB_PATH` (default `data/app.db`); tables created on each connect if missing; `get_board` (creates user and seeds default board on first read), `save_board`. See `docs/DATABASE.md`
- `app/board.py` - board routes
- `app/ai.py` - OpenRouter client (OpenAI SDK, `OPENROUTER_API_KEY`); model from `OPENROUTER_MODEL`, default `nvidia/nemotron-3.5-super-vl:free` (free, rate limited by OpenRouter). `complete(messages)` returns plain text. `chat(board, history, message)` sends the system prompt with the board, the history and the message, requesting strict structured output `{reply, board | null}` with `provider.require_parameters` so OpenRouter only routes to providers that support it. The AI sees and returns a nested board (columns containing card lists, since strict schemas cannot express the `cards` dict); `to_ai_board` / `from_ai_board` convert, and `from_ai_board` applies the normal `Board` validation. An invalid AI board is not applied and a note is added to the reply. If the OpenRouter call fails or its output cannot be parsed, the error is logged and `FAILED_REPLY` is returned with no board, so `/api/chat` does not return 500
- `app/chat.py` - chat route; saves the AI's board when it returns one
- `tests/` - pytest tests using FastAPI's `TestClient`; `conftest.py` points `STATIC_DIR` at a temporary folder, gives each test its own `DB_PATH`, and provides a signed-in `client` fixture

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/login` - `{username, password}`; 401 on bad credentials
- `POST /api/logout` - clears the session
- `GET /api/me` - `{username}` or 401
- `GET /api/board` - the signed-in user's board (401 if signed out)
- `PUT /api/board` - replace the whole board; 422 if invalid, 401 if signed out
- `POST /api/chat` - `{message, history: [{role: user|assistant, content}]}` returns `{reply, board | null}`; `board` is the saved board when the AI changed it

## Commands

- `uv sync` - install dependencies
- `uv run pytest` - run tests (no network calls; tests marked `live` are skipped)
- `uv run --env-file ../.env pytest -m live` - run the live OpenRouter tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000 (copy `frontend/out` to `backend/static` first)

In Docker, the app runs from `/app` with the same layout.
