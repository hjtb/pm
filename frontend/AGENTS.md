# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Built as a static export (`output: "export"`) into `out/`, which the Docker image copies into the backend's static directory and serves at `/`. The board is loaded from and saved to the backend (`/api/board`).

## Structure

- `src/app/layout.tsx` - root layout; loads fonts (Orbitron for display, Rajdhani for body), `globals.css`, and the fixed `.tron-backdrop` (animated perspective grid behind every page)
- `src/app/page.tsx` - client page; calls `/api/me` on load and shows `LoginForm` when signed out, `KanbanBoard` when signed in, or an error if the server cannot be reached
- `src/lib/api.ts` - fetch helpers: `getMe`, `login`, `signup` (returns an error message or null), `logout`, `getActivity`, `getTokens`, `createToken`, `deleteToken`, `getBoard`, `saveBoard`, `sendChat`
- `src/components/LoginForm.tsx` - username/password form with a toggle between Sign in and Sign up; shows the error from a failed sign in or sign up (taken username, invalid input)
- `src/app/globals.css` - Tailwind import, CSS variables for the dark neon theme (`--cyan`, `--magenta`, `--gold`, `--bg`, `--panel`, `--panel-strong`, `--text`, `--muted`, `--stroke`, `--glow*`), the `.tron-backdrop` grid and the equalizer animation (both off under `prefers-reduced-motion`)
- `src/lib/music.ts` - `startMusic()` synthesizes an original French house loop (122 BPM, kick sidechain pumping a bass / chord stab / arp bus, slow filter sweep) with the Web Audio API and returns a stop function; no audio files
- `src/components/MusicToggle.tsx` - header button (`Play music` / `Stop music`) that starts and stops the loop; audio needs a user gesture, so it is off until clicked, and it stops on unmount (log out)
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), `initialData` (5 columns, 8 cards; used by tests only, the backend seeds new boards), `moveCard` (pure function for drag and drop reordering), `createId`, `cardMatches` (case-insensitive search on title or details; empty query matches all)
- `src/components/KanbanBoard.tsx` - loads the board from the API (shows a loading state until then, or an error asking the user to reload if the load fails); every change goes through `update`, which sets state and saves the whole board with `PUT /api/board` (saves are queued so they run one at a time, in order), showing an alert if a save fails (cleared by the next successful save); while a chat request is pending the columns are `inert` and dimmed, so the AI's board cannot overwrite edits made meanwhile; a search query (client only) filters the cards passed to each column, so column counts show matches, and sets `isFiltering`; handlers for drag end, rename column, add, edit and delete card; header with Log out button (`onLogout` prop) and `DndContext`. The page is full screen height: a compact header (title, card count, search input, `MusicToggle`, Activity, API tokens and Log out icon buttons), then the five columns as a full-width grid (220px minimum each, scrolling horizontally when narrower; the open chat panel takes 340px). Each column gets a neon accent from `COLUMN_ACCENTS`, passed as `accent` and exposed to its children as the `--accent` CSS variable
- `src/components/KanbanColumn.tsx` - droppable column filling the board height (its card list scrolls on its own) with an uncontrolled title input (keyed by the saved title) that commits on blur or Enter and restores the saved title if left empty; sortable card list (`SortableContext` is `disabled` while `isFiltering`, since hidden cards would make drop positions ambiguous; an empty filtered column shows No matches), `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card showing title, details (an italic "No details yet." placeholder when empty; empty details are saved as `""`), pencil and trash icon buttons (lucide-react, labelled `Edit <title>` / `Delete <title>`) overlaid top-right, faint until the card is hovered or focused; Edit switches to an inline form with Save and Cancel icon buttons. Exports the shared `cardClass`, `inputClass` and `iconButtonClass` styles. While editing, dnd-kit attributes and listeners are not applied, so the card cannot be dragged and its inputs are not marked disabled
- `src/components/ChatSidebar.tsx` - AI chat panel, sticky on the right of the board (the board wrapper uses `overflow-clip`, not `overflow-hidden`, so sticky works); collapsible to a floating Ask AI button. Keeps the conversation in React state and sends it as `history` with each message; Enter sends, Shift+Enter adds a newline. Reports its pending state with `onPendingChange`, and waits for queued board saves (`waitForSaves`) before sending so the AI reads the latest board. When a reply includes a board it calls `onBoardUpdate` (the board's `setBoard`; the backend has already saved it)
- `src/components/ActivityPanel.tsx` - floating panel opened from the header History button (`Activity`); loads `GET /api/activity` each time it opens and lists summary, source (You, AI, MCP) and local time
- `src/components/TokensPanel.tsx` - floating panel opened from the header key button (`API tokens`): create a named token (shown once, with a copy button and the `claude mcp add` command for `http://localhost:8000/mcp/`), list and revoke tokens. Only one of the Activity and Tokens panels is open at a time (`panel` state in `KanbanBoard`)
- `src/components/KanbanCardPreview.tsx` - card shown in the drag overlay
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required, details optional)

## Data model

`BoardData` is `{ columns: Column[], cards: Record<string, Card> }`. Columns hold ordered `cardIds`; cards are looked up by id.

## Drag and drop

`@dnd-kit/core` and `@dnd-kit/sortable`. `PointerSensor` with a 6px activation distance so clicks on buttons and inputs do not start a drag. `moveCard` handles reordering within a column, moving between columns, and dropping on an empty column.

## Tests

- Unit (Vitest, jsdom, Testing Library): `src/lib/kanban.test.ts`, `src/components/KanbanBoard.test.tsx`, `src/app/page.test.tsx` (auth flow), `src/components/ChatSidebar.test.tsx` (chat flow and AI board updates); all stub `fetch`. Run `npm run test:unit`.
- E2E (Playwright, Chromium): `tests/auth.spec.ts`, `tests/chat.spec.ts` (`/api/chat` mocked with `page.route`), `tests/kanban.spec.ts` (signs in and resets the board to `initialData` via the API before each test, and reloads to check each change persisted). Runs against the Docker container on port 8000; start it first with `scripts/start`. Run `npm run test:e2e`. This overwrites the `user` board in the running container.
- The card element has `role="button"` from dnd-kit and its accessible name includes its child buttons, so select card buttons by exact name. Next.js adds its own `role="alert"` route announcer, so filter alerts by text.
