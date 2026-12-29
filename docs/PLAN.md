# Project Plan

Each part has a checklist, tests and success criteria. The agent checks off items as they are completed and stops for user approval where noted.

## Decisions

| Topic | Decision |
|---|---|
| Card editing | Added in Part 3 |
| AI abilities | Create, edit, move and delete cards; rename columns |
| Columns | Fixed set of five (Backlog, Discovery, In Progress, Review, Done); renamable, not addable or removable |
| Storage | SQLite, one JSON blob per user's board |
| Database location | `/app/data/app.db` in the container, on a named Docker volume `pm-data` |
| Chat history | Kept in the browser only, sent with each chat request |
| Docker | One multi-stage Dockerfile at the project root: Node builds the static Next.js export, then a Python image with uv runs FastAPI. Plain `docker build` / `docker run`, port 8000 |
| Sign-in | Server-side session cookie (Starlette `SessionMiddleware`) |
| AI tests | Mocked in unit tests, plus one opt-in live "2+2" test |
| AI model | Free `nvidia/nemotron-3.5-super-vl:free` by default (changed from `openai/gpt-oss-120b` in Part 10, then from `meta/muse-ember-1.1:free`, see the notes there); override with `OPENROUTER_MODEL` |

## Target layout

```
Dockerfile
.dockerignore
backend/
  pyproject.toml, uv.lock
  app/main.py        FastAPI app, API routes, static file mount
  app/auth.py        login, logout, session dependency
  app/db.py          SQLite setup and board read/write
  app/models.py      Pydantic models for the board
  app/ai.py          OpenRouter client and chat logic
  tests/
frontend/            Next.js, built with output: "export"
scripts/
  start.sh, stop.sh       Mac and Linux
  start.ps1, stop.ps1     Windows
docs/
```

API routes live under `/api`. The static frontend is mounted at `/` after the API routes.

---

## Part 1: Plan

- [x] Review AGENTS.md, this plan and the existing frontend
- [x] Resolve open questions with the user (see Decisions)
- [x] Enrich this document with checklists, tests and success criteria
- [x] Create `frontend/AGENTS.md` describing the existing frontend
- [x] User reviews and approves this plan

Success criteria: user approves the plan.

## Part 2: Scaffolding

- [x] Create `backend/` as a uv project (`pyproject.toml`, `uv.lock`) with FastAPI and uvicorn; pytest and httpx2 (required by Starlette's test client) as dev dependencies
- [x] `app/main.py` with `GET /api/health` returning `{"status": "ok"}`
- [x] Serve a placeholder `static/index.html` at `/` that says hello world and calls `/api/health`, showing the result
- [x] `Dockerfile` (Python stage only for now) running `uv sync --frozen` and `uvicorn` on port 8000
- [x] `.dockerignore` (node_modules, .next, out, .venv, .env, data)
- [x] `scripts/start.sh` and `scripts/start.ps1`: build the image, remove any old `pm` container, run it detached with `-p 8000:8000`, `--env-file .env`, `-v pm-data:/app/data`
- [x] `scripts/stop.sh` and `scripts/stop.ps1`: stop and remove the `pm` container
- [x] Add `frontend/test-results/` and `frontend/playwright-report/` to `.gitignore`; remove the committed `test-results` file
- [x] `.gitattributes` forcing LF for `*.sh` so the scripts work when checked out on Windows
- [x] Update `backend/AGENTS.md` and `scripts/AGENTS.md`

Tests:
- pytest: `/api/health` returns 200 and the expected JSON; `/` returns the HTML page

Success criteria:
- `scripts/start` brings up the container; http://localhost:8000 shows hello world and the health check result
- `scripts/stop` stops it
- `uv run pytest` passes

## Part 3: Add in Frontend

- [x] Set `output: "export"` in `next.config.ts`; confirm `npm run build` produces `out/`
- [x] Add a Node build stage to the Dockerfile; copy `frontend/out` into the Python image as the static directory; remove the placeholder page
- [x] Add card editing: an Edit button on each card switches to inline title and details inputs with Save and Cancel; dnd-kit attributes and listeners are not applied while editing
- [x] Add `handleEditCard` in `KanbanBoard` and pass it through `KanbanColumn`
- [x] Remove the no-op `useMemo` around `board.cards`
- [x] Point Playwright at http://127.0.0.1:8000 (the running container) instead of the dev server
- [x] Backend reads the static directory from `STATIC_DIR` so tests can use a temporary folder; placeholder page removed and `backend/static/` gitignored
- [x] Fix test type declarations (`vitest/globals`) so `tsc` and `next build` type-check cleanly
- [x] Update `frontend/AGENTS.md`

Tests:
- Vitest: edit a card's title and details and see the new values; cancel leaves the card unchanged; existing tests still pass
- Playwright: board loads at `/` from the container; add, edit, delete and drag a card; rename a column
- pytest: `/` serves the built `index.html`

Success criteria: the Kanban demo, including editing, works at http://localhost:8000 from Docker; all tests pass.

## Part 4: Fake user sign in

- [x] Add `SessionMiddleware` with a secret from the `SESSION_SECRET` env var, falling back to a random value generated at startup
- [x] `POST /api/login` checks `user` / `password`, stores the username in the session; 401 on bad credentials
- [x] `POST /api/logout` clears the session
- [x] `GET /api/me` returns `{"username": ...}` or 401
- [x] Frontend: on load call `/api/me`; show a `LoginForm` if 401, otherwise the board
- [x] Log out button in the board header

Tests:
- pytest: login success and failure, `/api/me` before and after login, logout clears the session
- Vitest: login form submits credentials and shows an error on failure; logout returns to the login form
- Playwright: login with wrong password shows an error; correct login shows the board; logout returns to login; reload while logged in stays logged in

Success criteria: the board is only visible after signing in; sign out works; all tests pass.

## Part 5: Database modeling

- [x] Write `docs/DATABASE.md` describing the approach:
  - `users` table: `id`, `username` (unique), `created_at`
  - `boards` table: `id`, `user_id` (unique, foreign key), `data` (JSON text in the `BoardData` shape), `updated_at`
  - One board per user for the MVP; the schema supports many users
  - The database file is created on startup if missing; a user's board is seeded with the default five columns on first read
- [x] Write `docs/board.schema.json`: a JSON Schema for the board blob, matching the frontend `BoardData` type
- [x] User reviews and approves the database design (keep the sample cards for new boards)

Success criteria: user signs off on `docs/DATABASE.md` and `docs/board.schema.json`.

## Part 6: Backend

- [x] `app/models.py`: Pydantic models `Card`, `Column`, `Board`; validate that every card id in a column exists in `cards`, every card appears in exactly one column, and the column ids match the fixed five
- [x] `app/db.py`: create the file and tables if missing on each connection (sqlite3 from the standard library); `get_board(username)` creates the user and default board if needed; `save_board(username, board)`
- [x] `GET /api/board` returns the signed-in user's board
- [x] `PUT /api/board` validates and saves the full board, returns it; 422 on invalid boards
- [x] Both routes return 401 when not signed in
- [x] Database path from the `DB_PATH` env var, defaulting to `data/app.db`
- [x] Update `backend/AGENTS.md`

Tests (pytest, each test using a temporary database file):
- Database created when missing; tables exist
- First `GET` returns the default board; `PUT` then `GET` returns the saved board
- Boards are isolated per user (by inserting a second user directly)
- Invalid boards rejected: unknown card id in a column, card in two columns, missing or extra column
- 401 when not signed in

Success criteria: all backend tests pass; data survives a container restart (checked manually with the start and stop scripts).

## Part 7: Frontend + Backend

- [x] `src/lib/api.ts` with `getBoard()` and `saveBoard(board)`
- [x] `KanbanBoard` loads the board from the API after sign in and shows a loading state until it arrives; `initialData` is no longer used at runtime (kept for tests)
- [x] After each change (move, rename, add, edit, delete) save the full board with `PUT /api/board`
- [x] Column renames save on blur or Enter rather than on every keystroke; an empty title reverts
- [x] Update `frontend/AGENTS.md`

Tests:
- Vitest: with `fetch` mocked, the board renders from the API response and each action sends the expected `PUT`
- Playwright: make each kind of change, reload, and confirm it persisted; log out and in again and confirm the board is unchanged

Success criteria: the board is fully persistent across reloads and container restarts; all tests pass.

## Part 8: AI connectivity

- [x] Add the `openai` package; `app/ai.py` creates a client with `base_url="https://openrouter.ai/api/v1"` and `OPENROUTER_API_KEY`
- [x] Model `openai/gpt-oss-120b`
- [x] A `complete(messages)` function returning the response text
- [x] Confirm the model supports structured outputs (`response_format` with a JSON schema) through OpenRouter, needed for Part 9; if not, report back to the user before continuing. Confirmed: strict `json_schema` works, returning either a full board or null. Part 9 sends `provider: {"require_parameters": true}` so OpenRouter only routes to providers that support it

Tests:
- pytest unit test with the client mocked
- Opt-in live test marked `live` (`uv run pytest -m live`), skipped by default: asks "What is 2+2?" and checks the answer contains "4"

Success criteria: the live test passes with the real key; default test runs make no network calls.

## Part 9: AI with the Kanban board

- [x] `POST /api/chat` takes `{message, history}` where `history` is a list of `{role, content}`; requires sign in
- [x] The backend builds the messages: a system prompt explaining the board format and what the AI may do (create, edit, move, delete cards; rename columns; not add or remove columns), the current board JSON, the history, then the user's message
- [x] Structured output schema: `{"reply": string, "board": Board | null}`; `board` is the complete updated board when the AI changes it. The AI uses a nested form (cards listed inside columns) because strict schemas cannot express the `cards` dict; the backend converts it
- [x] If `board` is present, validate it with the Part 6 models and save it; if invalid, do not save and return the reply with a note that the change could not be applied
- [x] Response: `{"reply": ..., "board": ...}` where `board` is the saved board or null

Tests (pytest, AI mocked):
- Reply with no board change leaves the database unchanged
- Reply with a valid board change saves it
- Invalid board from the AI (for example a removed column) is not saved
- The prompt sent to the AI contains the current board JSON, the history and the message
- 401 when not signed in
- Live test (opt-in): ask the AI to add a card to Backlog and confirm the saved board has it

Success criteria: the AI can make each kind of permitted change through `/api/chat`; all tests pass.

## Part 10: AI chat sidebar

- [x] `ChatSidebar` component on the right of the board, collapsible; message list, input and a purple send button
- [x] History kept in React state and sent with each request; a pending indicator while waiting
- [x] When the response includes a board, replace the board state so the UI refreshes immediately
- [x] Show an error message in the chat if the request fails
- [x] Styled with the project color scheme; works alongside the five-column layout (columns have a 240px minimum width and the board scrolls horizontally when the panel is open on narrower screens)
- [x] Update `frontend/AGENTS.md` and `backend/AGENTS.md`

Tests:
- Vitest (fetch mocked): sending a message shows the user message and the reply; history is sent on the second message; a returned board updates the columns
- Playwright with the `/api/chat` route mocked: chat flow and board refresh
- Manual check against the real AI: ask it to create, move, edit and delete cards and rename a column

Resolved issue: with `openai/gpt-oss-120b`, the model once replied that it had deleted a card while returning `board: null`, so nothing changed. The OpenRouter account then ran out of credit. By decision of the user the app now defaults to a free model, set by `OPENROUTER_MODEL`. Free models with structured output support were evaluated on a six-step scenario (add, move, edit, rename column, delete, refuse to add a column), checking the saved board after each step: `meta/muse-ember-1.1:free` and `nvidia/nemotron-3.5-super-vl:free` both passed 12/12 over two runs. Meta was chosen as the default for faster, cleaner replies. Later OpenRouter stopped offering `meta/muse-ember-1.1:free` (404 "unavailable for free"), so the default became the runner-up `nvidia/nemotron-3.5-super-vl:free`, which passes the live tests.
