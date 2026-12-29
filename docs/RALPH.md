# Ralph loop: users, activity, search, MCP

Spec for an automated loop. Each pass does the next unchecked part below, end to end, then stops. Decisions here are final; do not revisit them.

## Every pass

1. Work on branch `ralph-improvements` (create it from `main` if missing). Read `git log` and this file to see what earlier passes did.
2. Take the first part with unchecked items. Finish it completely in this pass. If it is already done, move to the next.
3. Follow `AGENTS.md` coding standards: simple, idiomatic, no extra features beyond this spec, no emojis, find root causes before fixing.
4. Keep the board shape in sync in all three places (`frontend/src/lib/kanban.ts`, `backend/app/models.py`, `docs/board.schema.json`) if it changes.
5. All checks must pass before committing:
   - `backend/`: `uv run pytest`
   - `frontend/`: `npm run lint`, `npm run test:unit`, `npm run build`
   - `scripts/start.ps1` (rebuild the container), then `frontend/`: `npm run test:e2e`
   Add tests for new behaviour (backend pytest, frontend unit, e2e where it is user-facing).
6. Update the relevant docs: `backend/AGENTS.md`, `frontend/AGENTS.md`, `docs/DATABASE.md`, `CLAUDE.md` architecture notes, README if setup changes.
7. Tick the part's items here, commit with a conventional message, and `git push -u origin ralph-improvements`.
8. When every item below is ticked and all checks pass, output `<promise>ALL PARTS DONE</promise>`. Never output it otherwise.

## Part 1: User accounts

- [x] `users` table: id, username (unique), password hash, created_at. Hash with stdlib `hashlib.scrypt` and a per-user random salt (no new dependency)
- [x] Seed the demo account `user` / `password` on startup if missing, so existing boards and e2e tests keep working
- [x] `POST /api/signup` (username 3-32 chars `[a-zA-Z0-9_-]`, password at least 8 chars; 409 if taken) signs the new user in; new users get the seeded default board
- [x] `POST /api/login` checks the database instead of the hardcoded pair
- [x] Frontend: Sign in / Sign up toggle on the login form, with error messages
- [x] Tests: signup, duplicate username, wrong password, two users have separate boards

## Part 2: Activity history

- [x] `activity` table: id, user_id, created_at, source (`user`, `ai`, `mcp`), summary text
- [x] On every board save, the backend diffs old and new boards and records one entry per change: card added, edited, moved (from column to column), deleted, column renamed. Same code path for the UI, AI chat and MCP
- [x] `GET /api/activity` returns the latest 50 entries for the signed-in user, newest first
- [x] Frontend: header button opens an Activity panel listing entries (time, source, summary); refreshes when opened
- [x] Tests for the diff function and the endpoint

## Part 3: Search and filter

- [x] Frontend only: a search input in the header filters cards by case-insensitive text in title or details; column counts show matches
- [x] While a filter is active, drag and drop is disabled (hidden cards would make reordering ambiguous); clearing the filter restores it
- [x] Tests: unit test for filtering, e2e for typing a query

## Part 4: API tokens

- [x] `api_tokens` table: id, user_id, name, token hash (sha256), created_at. Token shown once on creation, prefixed `pm_`
- [x] `GET/POST /api/tokens`, `DELETE /api/tokens/{id}` (session auth, own tokens only)
- [x] Frontend: header button opens a Tokens panel to create (name), copy once, list and revoke tokens; shows the MCP URL `http://localhost:8000/mcp/` and the `claude mcp add` command
- [x] Tests for create, list, revoke and that a revoked token stops working

## Part 5: MCP server

- [x] Add the official `mcp` Python SDK; mount a FastMCP streamable HTTP app at `/mcp` in the FastAPI app (stateless HTTP, JSON responses)
- [x] Auth: `Authorization: Bearer pm_...` checked against `api_tokens`; requests without a valid token get 401
- [x] Tools: `get_board`, `add_card(column_id, title, details)`, `edit_card(card_id, title?, details?)`, `move_card(card_id, column_id, position?)`, `delete_card(card_id)`, `rename_column(column_id, title)`. Each validates through the `Board` model and saves through the same path as the UI, recording activity with source `mcp`
- [x] Tests using the SDK's client against the app (list tools, call each tool, bad token rejected)
- [x] Docs: how to connect Claude Code (`claude mcp add --transport http pm http://localhost:8000/mcp/ --header "Authorization: Bearer <token>"`) and Claude Desktop

## Part 6: Review and polish

- [ ] Review the whole branch diff for bugs, security issues (auth on every route, token handling, input limits) and leftover complexity; fix what is found
- [ ] Make sure `docs/code_review.md` reflects anything left open, README covers sign up and MCP briefly
- [ ] Full check run green, final commit pushed
