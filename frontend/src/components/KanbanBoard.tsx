"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { History, KeyRound, LogOut, Search, X } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { ChatSidebar } from "@/components/ChatSidebar";
import { ActivityPanel } from "@/components/ActivityPanel";
import { TokensPanel } from "@/components/TokensPanel";
import { MusicToggle } from "@/components/MusicToggle";
import { cardMatches, createId, moveCard, type BoardData } from "@/lib/kanban";
import { getBoard, saveBoard } from "@/lib/api";

// Neon colour per column, left to right.
const COLUMN_ACCENTS = ["#2fe6ff", "#3d8bff", "#c45cff", "#ff4fa3", "#ecad0a"];

// Prefer what is under the pointer: closestCorners alone measures against the whole
// full-height column, so in an empty column a card in the next column wins.
const collisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length > 0 ? hits : closestCorners(args);
};

type KanbanBoardProps = {
  onLogout: () => void;
};

export const KanbanBoard = ({ onLogout }: KanbanBoardProps) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isAiPending, setIsAiPending] = useState(false);
  const [panel, setPanel] = useState<"activity" | "tokens" | null>(null);
  const [query, setQuery] = useState("");
  // Hidden cards would make drop positions ambiguous, so the columns disable dragging
  // while filtering.
  const isFiltering = query.trim() !== "";
  // Saves run one at a time, in order, so an older board can never overwrite a newer one.
  const saveQueue = useRef(Promise.resolve());

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  useEffect(() => {
    getBoard().then(setBoard, () => setLoadFailed(true));
  }, []);

  if (loadFailed) {
    return (
      <p role="alert" className="p-12 text-sm font-semibold text-[var(--magenta)]">
        Your board could not be loaded. Reload the page to try again, signing in
        again if asked.
      </p>
    );
  }

  if (!board) {
    return (
      <p className="p-12 font-display text-sm uppercase tracking-[0.3em] text-[var(--cyan)]">
        Loading board...
      </p>
    );
  }

  const update = (next: BoardData) => {
    setBoard(next);
    saveQueue.current = saveQueue.current
      .then(() => saveBoard(next))
      .then(
        () => setSaveFailed(false),
        () => setSaveFailed(true)
      );
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id) {
      return;
    }

    const columns = moveCard(board.columns, active.id as string, over.id as string);
    if (columns !== board.columns) {
      update({ ...board, columns });
    }
  };

  const handleRenameColumn = (columnId: string, title: string) => {
    update({
      ...board,
      columns: board.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    });
  };

  const handleAddCard = (columnId: string, title: string, details: string) => {
    const id = createId("card");
    update({
      cards: {
        ...board.cards,
        [id]: { id, title, details },
      },
      columns: board.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: [...column.cardIds, id] }
          : column
      ),
    });
  };

  const handleEditCard = (cardId: string, title: string, details: string) => {
    update({
      ...board,
      cards: {
        ...board.cards,
        [cardId]: { id: cardId, title, details },
      },
    });
  };

  const handleDeleteCard = (columnId: string, cardId: string) => {
    update({
      cards: Object.fromEntries(
        Object.entries(board.cards).filter(([id]) => id !== cardId)
      ),
      columns: board.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) }
          : column
      ),
    });
  };

  const activeCard = activeCardId ? board.cards[activeCardId] : null;

  const cardCount = Object.keys(board.cards).length;

  return (
    <div className="flex h-screen overflow-clip">
      <main className="flex h-screen min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--stroke)] bg-[var(--panel-strong)] px-6 py-3 shadow-[0_1px_0_rgba(47,230,255,0.35),0_6px_24px_rgba(47,230,255,0.08)]">
          <div className="flex items-center gap-4">
            <div className="h-8 w-1 rounded-full bg-[var(--cyan)] shadow-[var(--glow)]" />
            <div>
              <h1 className="font-display text-xl font-bold uppercase tracking-[0.25em] text-[var(--text)] [text-shadow:0_0_10px_rgba(47,230,255,0.7)]">
                Kanban Studio
              </h1>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]">
                {cardCount} cards / {board.columns.length} columns
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search cards"
                aria-label="Search cards"
                className="h-9 w-56 rounded-md border border-[var(--stroke)] bg-black/40 pl-8 pr-8 text-sm text-[var(--text)] placeholder:text-[var(--muted)] outline-none transition focus:border-[var(--cyan)] focus:shadow-[var(--glow)] [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  title="Clear search"
                  className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-[var(--muted)] hover:text-[var(--cyan)]"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <MusicToggle />
            <button
              type="button"
              onClick={() => setPanel(panel === "activity" ? null : "activity")}
              aria-label="Activity"
              aria-pressed={panel === "activity"}
              title="Activity"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--stroke)] text-[var(--muted)] transition hover:border-[var(--cyan)] hover:text-[var(--cyan)] hover:shadow-[var(--glow)]"
            >
              <History size={16} />
            </button>
            <button
              type="button"
              onClick={() => setPanel(panel === "tokens" ? null : "tokens")}
              aria-label="API tokens"
              aria-pressed={panel === "tokens"}
              title="API tokens"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--stroke)] text-[var(--muted)] transition hover:border-[var(--cyan)] hover:text-[var(--cyan)] hover:shadow-[var(--glow)]"
            >
              <KeyRound size={16} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Log out"
              title="Log out"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--stroke)] text-[var(--muted)] transition hover:border-[var(--magenta)] hover:text-[var(--magenta)] hover:shadow-[var(--glow-magenta)]"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>

        {panel === "activity" && <ActivityPanel onClose={() => setPanel(null)} />}
        {panel === "tokens" && <TokensPanel onClose={() => setPanel(null)} />}

        {saveFailed && (
          <p
            role="alert"
            className="mx-4 mt-4 rounded-md border border-[var(--magenta)] bg-[var(--panel-strong)] px-4 py-2 text-sm font-semibold text-[var(--magenta)]"
          >
            Your last change could not be saved. Reload the page to see your saved
            board, signing in again if asked.
          </p>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section
            inert={isAiPending}
            aria-busy={isAiPending}
            data-testid="board-columns"
            className={clsx(
              "grid min-h-0 flex-1 grid-cols-[repeat(5,minmax(220px,1fr))] gap-4 overflow-x-auto p-4 transition",
              isAiPending && "opacity-50"
            )}
          >
            {board.columns.map((column, index) => (
              <KanbanColumn
                key={column.id}
                column={column}
                accent={COLUMN_ACCENTS[index % COLUMN_ACCENTS.length]}
                cards={column.cardIds
                  .map((cardId) => board.cards[cardId])
                  .filter((card) => cardMatches(card, query))}
                isFiltering={isFiltering}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onDeleteCard={handleDeleteCard}
                onEditCard={handleEditCard}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[260px]">
                <KanbanCardPreview card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>
      <ChatSidebar
        onBoardUpdate={setBoard}
        onPendingChange={setIsAiPending}
        waitForSaves={() => saveQueue.current}
      />
    </div>
  );
};
