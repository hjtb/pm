# Backend

Python FastAPI app, managed with uv.

## Structure

- `app/main.py` - FastAPI app; API routes under `/api`; static site mounted at `/` from `STATIC_DIR` (default `backend/static/`, gitignored). In Docker this holds the built frontend
- `app/auth.py` - hardcoded sign in (`user` / `password`) stored in a signed session cookie (`SessionMiddleware`, secret from `SESSION_SECRET` or random at startup); `current_user` dependency for protected routes
- `tests/` - pytest tests using FastAPI's `TestClient`; `conftest.py` points `STATIC_DIR` at a temporary folder

## Routes

- `GET /api/health` - returns `{"status": "ok"}`
- `POST /api/login` - `{username, password}`; 401 on bad credentials
- `POST /api/logout` - clears the session
- `GET /api/me` - `{username}` or 401

## Commands

- `uv sync` - install dependencies
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000 (copy `frontend/out` to `backend/static` first)

In Docker, the app runs from `/app` with the same layout.
