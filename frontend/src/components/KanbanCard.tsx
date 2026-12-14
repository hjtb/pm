import { useState, type FormEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { Check, Pencil, Trash2, X } from "lucide-react";
import type { Card } from "@/lib/kanban";

type KanbanCardProps = {
  card: Card;
  onDelete: (cardId: string) => void;
  onEdit: (cardId: string, title: string, details: string) => void;
};

export const cardClass =
  "rounded-md border border-[var(--stroke)] bg-[var(--panel-strong)] px-3 py-2.5 transition hover:border-[var(--accent,var(--cyan))] hover:shadow-[0_0_14px_-4px_var(--accent,var(--cyan))]";

export const inputClass =
  "w-full rounded-md border border-[var(--stroke)] bg-black/40 px-2.5 py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] outline-none transition focus:border-[var(--cyan)] focus:shadow-[var(--glow)]";

export const iconButtonClass =
  "flex h-7 w-7 items-center justify-center rounded text-[var(--muted)] transition";

export const KanbanCard = ({ card, onDelete, onEdit }: KanbanCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(card.title);
  const [details, setDetails] = useState(card.details);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const startEditing = () => {
    setTitle(card.title);
    setDetails(card.details);
    setIsEditing(true);
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    onEdit(card.id, title.trim(), details.trim());
    setIsEditing(false);
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx("group relative", cardClass, isDragging && "opacity-40")}
      {...(isEditing ? {} : { ...attributes, ...listeners })}
      data-testid={`card-${card.id}`}
    >
      {isEditing ? (
        <form onSubmit={handleSave} className="space-y-2">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            aria-label="Card title"
            className={clsx(inputClass, "font-semibold")}
            required
          />
          <textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            aria-label="Card details"
            rows={3}
            className={clsx(inputClass, "resize-none")}
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              aria-label="Cancel"
              title="Cancel"
              className={clsx(iconButtonClass, "hover:text-[var(--text)]")}
            >
              <X size={16} />
            </button>
            <button
              type="submit"
              aria-label="Save"
              title="Save"
              className={clsx(iconButtonClass, "text-[var(--cyan)] hover:shadow-[var(--glow)]")}
            >
              <Check size={16} />
            </button>
          </div>
        </form>
      ) : (
        <>
          <h4 className="break-words pr-12 text-[15px] font-semibold leading-5 text-[var(--text)]">
            {card.title}
          </h4>
          <p className="mt-1 break-words text-sm leading-5 text-[var(--muted)]">
            {card.details || <span className="italic">No details yet.</span>}
          </p>
          <div className="absolute right-1 top-1 flex opacity-30 transition group-hover:opacity-100 group-focus-within:opacity-100">
            <button
              type="button"
              onClick={startEditing}
              aria-label={`Edit ${card.title}`}
              title="Edit"
              className={clsx(iconButtonClass, "hover:text-[var(--cyan)]")}
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(card.id)}
              aria-label={`Delete ${card.title}`}
              title="Delete"
              className={clsx(iconButtonClass, "hover:text-[#ff4f6d]")}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </>
      )}
    </article>
  );
};
