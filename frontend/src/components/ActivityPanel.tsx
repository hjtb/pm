import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { getActivity, type ActivityEntry } from "@/lib/api";
import { iconButtonClass } from "@/components/KanbanCard";

const SOURCE_LABELS = { user: "You", ai: "AI", mcp: "MCP" };

type ActivityPanelProps = {
  onClose: () => void;
};

// Loads the latest entries each time it is opened (mounted).
export const ActivityPanel = ({ onClose }: ActivityPanelProps) => {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getActivity().then(setEntries, () => setFailed(true));
  }, []);

  return (
    <section
      aria-label="Activity"
      className="fixed right-4 top-16 z-30 flex max-h-[70vh] w-[340px] flex-col rounded-lg border border-[var(--cyan)] bg-[var(--panel-strong)] shadow-[0_0_30px_-8px_rgba(47,230,255,0.6)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-[var(--stroke)] px-4 py-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-[0.25em] text-[var(--cyan)]">
          Activity
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close activity"
          className={`${iconButtonClass} hover:text-[var(--cyan)]`}
        >
          <X size={14} />
        </button>
      </div>
      <div className="overflow-y-auto px-4 py-3 text-sm">
        {failed ? (
          <p role="alert" className="font-semibold text-[var(--magenta)]">
            Activity could not be loaded.
          </p>
        ) : !entries ? (
          <p className="text-[var(--muted)]">Loading...</p>
        ) : entries.length === 0 ? (
          <p className="text-[var(--muted)]">No changes yet.</p>
        ) : (
          <ol className="space-y-3">
            {entries.map((entry, index) => (
              <li key={index}>
                <p className="text-[var(--text)]">{entry.summary}</p>
                <p className="text-xs text-[var(--muted)]">
                  {SOURCE_LABELS[entry.source]} / {new Date(entry.created_at).toLocaleString()}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
};
