import clsx from "clsx";
import type { CSSProperties } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, Column } from "@/lib/kanban";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";

type KanbanColumnProps = {
  column: Column;
  accent: string;
  cards: Card[];
  isFiltering: boolean;
  onRename: (columnId: string, title: string) => void;
  onAddCard: (columnId: string, title: string, details: string) => void;
  onDeleteCard: (columnId: string, cardId: string) => void;
  onEditCard: (cardId: string, title: string, details: string) => void;
};

export const KanbanColumn = ({
  column,
  accent,
  cards,
  isFiltering,
  onRename,
  onAddCard,
  onDeleteCard,
  onEditCard,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <section
      ref={setNodeRef}
      style={{ "--accent": accent } as CSSProperties}
      className={clsx(
        "flex min-h-0 flex-col rounded-lg border border-[var(--stroke)] border-t-2 border-t-[var(--accent)] bg-[var(--panel)] backdrop-blur-md transition",
        "shadow-[0_-4px_18px_-6px_var(--accent)]",
        isOver && "border-[var(--accent)] shadow-[0_0_24px_-4px_var(--accent)]"
      )}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-center gap-2 px-3 pt-3">
        <input
          key={column.title}
          defaultValue={column.title}
          onBlur={(event) => {
            const title = event.target.value.trim();
            if (!title) {
              event.target.value = column.title;
            } else if (title !== column.title) {
              onRename(column.id, title);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
            }
          }}
          className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 font-display text-sm font-semibold uppercase tracking-[0.15em] text-[var(--accent)] outline-none [text-shadow:0_0_8px_var(--accent)] focus:bg-black/30"
          aria-label="Column title"
        />
        <span
          className="rounded border border-[var(--accent)] px-2 py-0.5 font-display text-[10px] font-semibold text-[var(--accent)]"
          title={`${cards.length} cards`}
        >
          {cards.length}
        </span>
      </div>
      <div className="mt-3 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-1">
        <SortableContext
          items={column.cardIds}
          strategy={verticalListSortingStrategy}
          disabled={isFiltering}
        >
          {cards.map((card) => (
            <KanbanCard
              key={card.id}
              card={card}
              onDelete={(cardId) => onDeleteCard(column.id, cardId)}
              onEdit={onEditCard}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-[var(--stroke)] px-3 py-6 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">
            {isFiltering ? "No matches" : "Drop a card here"}
          </div>
        )}
      </div>
      <div className="p-3">
        <NewCardForm onAdd={(title, details) => onAddCard(column.id, title, details)} />
      </div>
    </section>
  );
};
