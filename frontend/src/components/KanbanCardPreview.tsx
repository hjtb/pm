import clsx from "clsx";
import type { Card } from "@/lib/kanban";
import { cardClass } from "@/components/KanbanCard";

type KanbanCardPreviewProps = {
  card: Card;
};

export const KanbanCardPreview = ({ card }: KanbanCardPreviewProps) => (
  <article className={clsx(cardClass, "rotate-2 border-[var(--cyan)] shadow-[var(--glow)]")}>
    <h4 className="break-words text-[15px] font-semibold leading-5 text-[var(--text)]">
      {card.title}
    </h4>
    <p className="mt-1 break-words text-sm leading-5 text-[var(--muted)]">
      {card.details || <span className="italic">No details yet.</span>}
    </p>
  </article>
);
