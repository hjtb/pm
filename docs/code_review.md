# Code Review

## Branch `ralph-improvements` (2026-12-29)

Scope: everything added on the branch (user accounts, activity history, search, API tokens, MCP server). Checked for bugs, auth on every route, token handling, input limits and leftover complexity.

Auth coverage: every `/api` route except `health`, `signup`, `login` and `logout` depends on `current_user`; `/mcp/` is wrapped by `TokenAuth`. Tokens are random 32-byte values stored as sha256, shown once, revocable, and scoped to their owner. Passwords use scrypt with a per-user salt and constant-time comparison.

| # | Severity | Area | Action |
|---|----------|------|--------|
| B1 | Medium | Backend | A signed session cookie for a user missing from the database (for example after resetting the `pm-data` volume with a fixed `SESSION_SECRET`) crashed protected routes with a 500. `current_user` now returns 401 (fixed, test added) |
| B2 | Medium | Backend | Login accepted passwords of any length and hashed them with scrypt, letting one request cost a lot of CPU. Login input is now capped like signup (fixed, test added) |
| B3 | Low | Backend | Every connection took a write lock to check the schema and demo account, so all requests queued briefly. Now done once per database file (fixed) |
| B4 | Low | Backend | The MCP token lookup ran blocking sqlite on the event loop. It now runs in a worker thread, like the sync tools (fixed) |
| B5 | Low | Frontend | Duplicated header button classes (fixed) |
| B6 | Low | Backend | The `activity` table grows without limit; only the latest 50 rows are read. Prune old rows if it ever matters (open) |
| B7 | Low | Frontend | An open tab does not see MCP or other-tab changes until reloaded, and its next save overwrites them (whole-board saves, last write wins). Documented in `docs/MCP.md` (open) |
| B8 | Low | Backend | `/mcp` without the trailing slash is served by the static site (a POST gets 405). Documented; the URL shown in the app has the slash (open) |
| B9 | Low | Backend | Usernames are case-sensitive, so `Alice` and `alice` are different accounts (open, by design for now) |
| B10 | Low | Backend | Card and column text, and chat messages, have no length limit (pre-existing; open) |

## Earlier review

Date: 2026-12-14. Scope: the whole repo (backend, frontend, Docker, scripts, docs) at commit `c4f68ca`.

## Summary

The code is small, readable and close to the plan. Board validation is strict and shared by the UI and AI paths, and the tests cover the main flows. All checks pass:

- Backend: `uv run pytest`, 36 passed (2 live tests skipped)
- Frontend: `npm run test:unit`, 21 passed; `npm run lint` and `npx tsc --noEmit` are clean
- E2E (Playwright) was not run, because it needs the container

The main risks are in how the frontend saves: failures are silent, and the AI can overwrite edits made while it is thinking. Most other items are small.

Severity: **High** means data can be lost or a feature breaks in normal use. **Medium** means a real bug or gap with a workaround. **Low** means cleanup.

## Actions

| # | Severity | Area | Action |
|---|----------|------|--------|
| 1 | High | Frontend | Handle board save failures, and show the user when a save fails (fixed) |
| 2 | High | Frontend/Backend | Stop AI replies from overwriting edits made while a chat request is pending (fixed) |
| 3 | Medium | Frontend | Make sure board saves cannot land out of order (fixed) |
| 4 | Medium | Backend | Return a friendly reply, not a 500, when the AI call fails or its output is malformed (fixed) |
| 5 | Medium | Frontend | Handle a failed board load instead of showing "Loading board..." forever (fixed) |
| 6 | Medium | Frontend | Stop saving the "No details yet." placeholder as card data (fixed) |
| 7 | Medium | Frontend | Add keyboard support for drag and drop |
| 8 | Low | Backend | Remove `ai.complete` or keep it on purpose as the connectivity check |
| 9 | Low | Backend | Cap the chat message and history size |
| 10 | Low | Docker | Pin the uv image, run as a non-root user, and tidy `.dockerignore` |
| 11 | Low | Frontend | Small fixes: login pending state, `getMe` errors, labels, `createId` |
| 12 | Low | Tests | Add tests for the cases above |

## Findings

### 1. Save failures are silent (High)

`frontend/src/components/KanbanBoard.tsx:46-49`

```ts
const update = (next: BoardData) => {
  setBoard(next);
  saveBoard(next);
};
```

The promise from `saveBoard` is never awaited or caught. If a save fails, the UI keeps showing the change and the user is not told. Nothing is stored, and the error becomes an unhandled promise rejection in the console.

This happens in normal use. When `SESSION_SECRET` is not set (the default, and `scripts/start` does not set it), the backend makes a random secret at startup (`backend/app/main.py:16`). After a container restart, the browser's old cookie is no longer valid, so every save returns 401. A user who left the tab open keeps editing, and all of those changes are lost.

Action:
- Catch save errors in `update` and show a visible error (for example "Changes not saved"). On a 401, return to the login form.
- Set `SESSION_SECRET` in `.env` (and note it in the README) so restarts do not sign users out.

Status: fixed. `update` now catches save errors and shows an alert telling the user to reload (signing in again if asked); the next successful save clears it. `SESSION_SECRET` is still not set, so a restart still signs users out, but they are now told.

### 2. AI replies overwrite edits made while the chat is pending (High)

`backend/app/chat.py:25-27`, `frontend/src/components/KanbanBoard.tsx:197`

The backend reads the board, waits for the AI (often several seconds on the free model), then saves the AI's whole board. The frontend then replaces its state with that board (`onBoardUpdate={setBoard}`). Any card moved, edited or added while "Thinking..." is shown is lost, both on screen and in the database.

Action, simplest first:
- Block board edits while a chat request is pending (for example, pass `isPending` up and show an overlay or disable the board). This is the smallest change and fits the MVP.
- Or, if editing during a chat must keep working: send a board version with the chat request and have the backend refuse to save when the stored board has changed since then.

Status: fixed with the first option. `ChatSidebar` reports its pending state with `onPendingChange`, and `KanbanBoard` makes the columns `inert` (no mouse, keyboard or drag input) and dims them until the reply arrives. The remaining gap (a save sent just before a chat message reaching the backend after the chat read the board) is closed by the fix for #3.

### 3. Saves can land out of order (Medium)

`frontend/src/lib/api.ts:33-42`, `backend/app/board.py:19-21`

Each change starts its own `PUT /api/board` straight away. FastAPI runs sync endpoints in a thread pool, so two quick saves (for example a drag followed at once by a delete) can be handled in either order. Last write wins, so the database can end up with the older board. This is less likely than #1 or #2, but it is a real race.

Action: send saves one at a time in the frontend: chain each save on the previous one, or only send the newest board once the current save finishes.

Status: fixed. `KanbanBoard` chains each save on a promise queue held in a ref, so saves run one at a time, in order. `ChatSidebar` waits for that queue before sending a message, so the AI always reads the latest saved board.

### 4. A malformed AI response returns 500 (Medium)

`backend/app/ai.py:112`

`AIResponse.model_validate_json` is outside the `try`. I checked this with a stubbed client: these AI outputs all return HTTP 500 from `/api/chat`:

- non-JSON text
- JSON with no `board` key
- `null` content

OpenRouter errors (rate limits on the free model, timeouts) and a missing `OPENROUTER_API_KEY` (`ai.py:26`, `KeyError`) also return 500. The frontend shows a generic "Something went wrong", so users get no hint. The free model's rate limit will make this common.

Action: catch `ValidationError` from parsing and `openai.APIError` from the call in `ai.chat`, and return a short reply such as "The AI did not respond, please try again" with `board: None`. Add a test for each case.

Status: fixed for API errors and malformed output. `ai.chat` catches `OpenAIError` and `ValidationError`, logs the exception and returns `FAILED_REPLY` with no board. A missing `OPENROUTER_API_KEY` still returns 500: that is a configuration error, and catching `KeyError` would hide real bugs.

### 5. A failed board load hangs on the loading text (Medium)

`frontend/src/components/KanbanBoard.tsx:34-36`

`getBoard().then(setBoard)` has no error handling. A 401 (see #1) or a 500 leaves "Loading board..." on screen forever. `frontend/src/app/page.tsx:12` has the same issue: if `getMe` fails on the network, the page stays blank.

Action: on error, show a message. On a 401, show the login form (for example, `onLogout` already sets the user to null).

Status: fixed. A failed board load shows an error asking the user to reload; after a reload, an expired session shows the login form through `/api/me`. If `/api/me` itself cannot be reached, `page.tsx` shows a "could not reach the server" error instead of a blank page.

### 6. "No details yet." is saved as card data (Medium)

`frontend/src/components/KanbanBoard.tsx:83` and `:98`

Empty details are replaced with the text "No details yet." before saving. That text then:

- becomes the card's real details
- shows up in the edit form, so the user has to delete it
- is sent to the AI as if the user wrote it

Cards made by the AI keep empty details, so the board ends up inconsistent.

Action: save `details` as entered, and show the placeholder only when rendering (`KanbanCard.tsx:92`, `KanbanCardPreview.tsx:15`) if `details` is empty.

Status: fixed. Details are saved as entered, and the cards show an italic "No details yet." when details are empty. Cards saved earlier with the placeholder text keep it until edited.

### 7. Drag and drop is mouse-only (Medium)

`frontend/src/components/KanbanBoard.tsx:28-32`

Only `PointerSensor` is registered. dnd-kit puts `role="button"` and `tabIndex` on cards, so keyboard users can focus a card but cannot move it.

Action: add `useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })`.

### 8. `ai.complete` is only used by tests (Low)

`backend/app/ai.py:29-31`

`complete` was the Part 8 connectivity check. No app code uses it now, only `test_ai.py` (including the live "2+2" test).

Action: either remove it and its tests, keeping `test_live_ai_adds_card` as the live check, or add a comment saying it is kept as a connectivity check. Removing it is simpler.

### 9. Chat input size is unbounded (Low)

`backend/app/chat.py:13-15`

`message` and `history` have no limits. The history grows with each turn and is sent to OpenRouter in full every time, so cost and latency keep growing, and a long chat can go past the model's context window (which becomes a 500, see #4).

Action: add `Field(max_length=...)` to `message` and cap the history (for example, keep only the last 20 messages) in the frontend or backend.

### 10. Docker and scripts (Low)

- `Dockerfile:9` uses `ghcr.io/astral-sh/uv:latest`. Pin a version so builds can be repeated.
- The container runs as root. Add a non-root user that owns `/app/data`.
- `Dockerfile:19` uses `uv run --no-dev`, which checks the environment against the lock at startup. Running `.venv/bin/uvicorn` directly, or adding `--frozen`, avoids that.
- `.dockerignore` lists `data`, which only matches the root folder. `backend/data` (the local dev DB) and `backend/static` are still sent to the build. They are not copied into the image, but they make the build context bigger. Use `**/data` and add `backend/static`.
- `scripts/start.*` fail with an unclear Docker error if `.env` is missing. One line in the README is enough.

### 11. Small frontend fixes (Low)

- `LoginForm.tsx:13-20`: there is no pending state, so a double click sends two logins, and a network error is an unhandled rejection. Disable the button while signing in.
- `NewCardForm.tsx:27-44`: the inputs have only placeholders. Add `aria-label`s to match the edit form.
- `kanban.ts:164-168`: `createId` uses `Math.random`. `crypto.randomUUID()` is simpler and has no real collision risk.
- `kanban.ts:18-72`: `initialData` is used only by tests but ships in the main bundle, and it duplicates `DEFAULT_BOARD` in `backend/app/models.py`. Move it to a test fixture.
- `KanbanColumn.tsx:45`: the title input is keyed by `column.title`, so an AI rename while the user is typing in that input remounts it and drops what they typed. Edge case; noted only.

### 12. Test gaps (Low)

The current suite is good. Add tests alongside the fixes:

- Backend: size limits (#9).

## Not issues

These were checked and are fine for the MVP:

- **CSRF:** the session cookie is `SameSite=Strict`, which covers it for same-origin JSON APIs.
- **Credentials:** real accounts with scrypt hashes; the seeded demo account `user` / `password` remains for the demo and tests.
- **Prompt injection through card text:** single-user board; the AI can only change that user's own board, and every AI board goes through full validation.
- **SQL:** all queries are parameterised. Opening a connection and running `CREATE TABLE IF NOT EXISTS` on every request is cheap at this scale.
- **Board shape:** `models.py`, `kanban.ts` and `board.schema.json` agree.
- **Strict schema:** `AIResponse` (with `extra="forbid"` and no defaults) produces a schema that strict mode accepts.
