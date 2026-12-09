# Backend

Python FastAPI app, managed with uv.

## Structure

- `app/main.py` - FastAPI app; API routes under `/api`; static site mounted at `/` from `STATIC_DIR` (default `backend/static/`, gitignored). In Docker this holds the built frontend
- `tests/` - pytest tests using FastAPI's `TestClient`; `conftest.py` points `STATIC_DIR` at a temporary folder

## Routes

- `GET /api/health` - returns `{"status": "ok"}`

## Commands

- `uv sync` - install dependencies
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000 (copy `frontend/out` to `backend/static` first)

In Docker, the app runs from `/app` with the same layout.
