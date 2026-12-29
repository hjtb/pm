# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Each area has its own detailed notes; read the relevant one before changing code there, and keep it up to date:
- `backend/AGENTS.md` - modules, routes, commands
- `frontend/AGENTS.md` - components, data model, drag and drop, test gotchas
- `scripts/AGENTS.md` - Docker start and stop
- `docs/PLAN.md` - the part-by-part plan with checklists; tick items off as they are done and stop for user approval where it says so
- `docs/DATABASE.md`, `docs/board.schema.json` - storage design and board JSON shape
- `docs/MCP.md` - connecting Claude Code and Claude Desktop to the MCP server, tool list
- `docs/RALPH.md` - spec and checklist for the improvement loop (users, activity, search, tokens, MCP)
- `docs/code_review.md` - review findings; the actions not marked "(fixed)" are still open

## Commands

Backend (run in `backend/`):
- `uv sync` - install
- `uv run pytest` - all tests (tests marked `live` are skipped by default)
- `uv run pytest tests/test_board.py::<test_name>` - a single test
- `uv run --env-file ../.env pytest -m live` - live OpenRouter tests
- `uv run uvicorn app.main:app --reload` - local server on port 8000 (copy `frontend/out` to `backend/static` first; the DB goes to `backend/data/app.db`)

Backend tests need no frontend build: `tests/conftest.py` points `STATIC_DIR` at a stub page and gives each test its own `DB_PATH`.

Frontend (run in `frontend/`):
- `npm run build` - static export into `out/`
- `npm run lint`
- `npm run test:unit` - Vitest; single file: `npx vitest run src/lib/kanban.test.ts`, single test: add `-t "name"`
- `npm run test:e2e` - Playwright against the running container at http://127.0.0.1:8000 (start it with `scripts/start` first; overwrites the `user` board). The image bakes in the frontend build, so rerun `scripts/start` after frontend changes
- `npm run dev` has no backend behind it (no proxy for `/api`), so sign-in and the board do not work there; use the container or the local uvicorn server instead

Whole app:
- `scripts/start.sh` / `scripts/stop.sh` (Mac, Linux), `scripts/start.ps1` / `scripts/stop.ps1` (Windows) - build the `pm` image and run it on port 8000 with `.env` and the `pm-data` volume

## Architecture

One Docker image: a Node stage builds the Next.js static export, then a Python 3.13 image runs FastAPI with uv. FastAPI serves `/api/*` routes and mounts the static site at `/` (from `STATIC_DIR`). There is no Next.js server at runtime, so the frontend is client-only and talks to the backend with same-origin `fetch` (`frontend/src/lib/api.ts`).

The board is a single JSON blob per user in SQLite (`DB_PATH`, `/app/data/app.db` in the container). Its shape is `{columns: [...], cards: {id: card}}` with columns holding ordered `cardIds`; it is defined three times and must stay in sync: TypeScript types in `frontend/src/lib/kanban.ts`, Pydantic models in `backend/app/models.py` (which enforce the five fixed column ids in order and that every card is in exactly one column), and `docs/board.schema.json`.

The frontend always saves the whole board (`PUT /api/board`) after every change; there are no per-card endpoints. Every save (UI, AI or MCP) goes through `db.save_board`, which records one `activity` row per change.

AI chat (`POST /api/chat`): chat history lives only in browser state and is sent with each request. The backend sends the current board, history and message to OpenRouter (OpenAI SDK, model from `OPENROUTER_MODEL`) requesting strict structured output `{reply, board | null}`. Because strict JSON schemas cannot express the `cards` dict, the AI sees and returns a nested board (cards inside columns); `to_ai_board` / `from_ai_board` in `backend/app/ai.py` convert. An AI board that fails validation is not saved. When a board is returned, the frontend replaces its state without re-saving (the backend already saved it).

MCP: `/mcp/` (`backend/app/mcp_server.py`, connection guide in `docs/MCP.md`) exposes board tools to AI tools, authenticated with per-user API tokens created in the app (`/api/tokens`, stored as sha256). MCP tests use the SDK client over `httpx2.ASGITransport` with base URL `http://localhost:8000` and start the app lifespan once per session (`tests/test_mcp.py`).

Auth: users sign up (`POST /api/signup`) and sign in against the `users` table (scrypt password hashes; the demo account `user` / `password` is seeded when each database file is first opened, if missing). The username is stored in a Starlette signed session cookie (secret from `SESSION_SECRET`, otherwise random at startup, so a restart signs everyone out); protected routes use the `current_user` dependency (which also returns 401 if the session's user no longer exists) in `backend/app/auth.py`.
