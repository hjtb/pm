# Backend

Python FastAPI app, managed with uv.

## Structure

- `app/main.py` - FastAPI app; API routes under `/api`; static site mounted at `/` from `static/`
- `static/` - placeholder hello world page (replaced by the built frontend in Part 3)
- `tests/` - pytest tests using FastAPI's `TestClient`

## Routes

- `GET /api/health` - returns `{"status": "ok"}`

## Commands

- `uv sync` - install dependencies
- `uv run pytest` - run tests
- `uv run uvicorn app.main:app --reload` - run locally on port 8000

In Docker, the app runs from `/app` with the same layout.
