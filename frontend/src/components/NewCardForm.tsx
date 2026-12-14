import { useState, type FormEvent } from "react";
import clsx from "clsx";
import { Plus, X } from "lucide-react";
import { iconButtonClass, inputClass } from "@/components/KanbanCard";

const initialFormState = { title: "", details: "" };

type NewCardFormProps = {
  onAdd: (title: string, details: string) => void;
};

export const NewCardForm = ({ onAdd }: NewCardFormProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [formState, setFormState] = useState(initialFormState);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formState.title.trim()) {
      return;
    }
    onAdd(formState.title.trim(), formState.details.trim());
    setFormState(initialFormState);
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-[var(--stroke)] py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted)] transition hover:border-[var(--accent,var(--cyan))] hover:text-[var(--accent,var(--cyan))]"
      >
        <Plus size={14} />
        Add a card
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <input
        value={formState.title}
        onChange={(event) => setFormState((prev) => ({ ...prev, title: event.target.value }))}
        placeholder="Card title"
        className={clsx(inputClass, "font-semibold")}
        autoFocus
        required
      />
      <textarea
        value={formState.details}
        onChange={(event) => setFormState((prev) => ({ ...prev, details: event.target.value }))}
        placeholder="Details"
        rows={2}
        className={clsx(inputClass, "resize-none")}
      />
      <div className="flex items-center gap-1">
        <button
          type="submit"
          className="flex-1 rounded-md bg-[var(--magenta)] py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-white shadow-[var(--glow-magenta)] transition hover:brightness-110"
        >
          Add card
        </button>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            setFormState(initialFormState);
          }}
          aria-label="Cancel"
          title="Cancel"
          className={clsx(iconButtonClass, "hover:text-[var(--text)]")}
        >
          <X size={16} />
        </button>
      </div>
    </form>
  );
};
