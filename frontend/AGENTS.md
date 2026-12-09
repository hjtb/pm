# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Built as a static export (`output: "export"`) into `out/`, which the Docker image copies into the backend's static directory and serves at `/`. Board state lives in React state and is lost on reload.

## Structure

- `src/app/layout.tsx` - root layout; loads fonts (Space Grotesk for display, Manrope for body) and `globals.css`
- `src/app/page.tsx` - client page; calls `/api/me` on load and shows `LoginForm` when signed out, `KanbanBoard` when signed in
- `src/lib/api.ts` - fetch helpers: `getMe`, `login`, `logout`
- `src/components/LoginForm.tsx` - username/password form; shows an error on failed sign in
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus surface/stroke/shadow)
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), `initialData` (5 columns, 8 cards), `moveCard` (pure function for drag and drop reordering), `createId`
- `src/components/KanbanBoard.tsx` - owns board state; handlers for drag end, rename column, add, edit and delete card; header with Log out button (`onLogout` prop) and `DndContext`
- `src/components/KanbanColumn.tsx` - droppable column with editable title input, sortable card list, `NewCardForm`
- `src/components/KanbanCard.tsx` - sortable card showing title, details, Edit and Remove buttons; Edit switches to an inline form. While editing, dnd-kit attributes and listeners are not applied, so the card cannot be dragged and its inputs are not marked disabled
- `src/components/KanbanCardPreview.tsx` - card shown in the drag overlay
- `src/components/NewCardForm.tsx` - toggleable form to add a card (title required, details optional)

## Data model

`BoardData` is `{ columns: Column[], cards: Record<string, Card> }`. Columns hold ordered `cardIds`; cards are looked up by id.

## Drag and drop

`@dnd-kit/core` and `@dnd-kit/sortable`. `PointerSensor` with a 6px activation distance so clicks on buttons and inputs do not start a drag. `moveCard` handles reordering within a column, moving between columns, and dropping on an empty column.

## Tests

- Unit (Vitest, jsdom, Testing Library): `src/lib/kanban.test.ts`, `src/components/KanbanBoard.test.tsx`, `src/app/page.test.tsx` (auth flow with `fetch` stubbed). Run `npm run test:unit`.
- E2E (Playwright, Chromium): `tests/auth.spec.ts`, `tests/kanban.spec.ts` (signs in via `/api/login` before each test). Runs against the Docker container on port 8000; start it first with `scripts/start`. Run `npm run test:e2e`.
- The card element has `role="button"` from dnd-kit and its accessible name includes its child buttons, so select card buttons by exact name. Next.js adds its own `role="alert"` route announcer, so filter alerts by text.

## Known gaps

- No persistence: the board resets on reload
