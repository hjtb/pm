import { useEffect, useRef, useState, type FormEvent } from "react";
import clsx from "clsx";
import { Bot, PanelRightClose, SendHorizontal } from "lucide-react";
import { iconButtonClass, inputClass } from "@/components/KanbanCard";
import type { BoardData } from "@/lib/kanban";
import { sendChat, type ChatMessage } from "@/lib/api";

type ChatSidebarProps = {
  onBoardUpdate: (board: BoardData) => void;
  // The board is locked while pending, so the AI's board cannot overwrite edits made meanwhile.
  onPendingChange: (isPending: boolean) => void;
  // Resolves once pending board saves finish, so the AI reads the latest board.
  waitForSaves: () => Promise<void>;
};

export const ChatSidebar = ({ onBoardUpdate, onPendingChange, waitForSaves }: ChatSidebarProps) => {
  const [isOpen, setIsOpen] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, isPending]);

  const send = async () => {
    const text = input.trim();
    if (!text || isPending) {
      return;
    }
    const history = messages;
    setMessages([...history, { role: "user", content: text }]);
    setInput("");
    setError("");
    setIsPending(true);
    onPendingChange(true);
    try {
      await waitForSaves();
      const result = await sendChat(text, history);
      setMessages((prev) => [...prev, { role: "assistant", content: result.reply }]);
      if (result.board) {
        onBoardUpdate(result.board);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsPending(false);
      onPendingChange(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send();
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-10 flex items-center gap-2 rounded-md border border-[var(--magenta)] bg-[var(--panel-strong)] px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.2em] text-[var(--magenta)] shadow-[var(--glow-magenta)] transition hover:bg-[var(--magenta)] hover:text-white"
      >
        <Bot size={16} />
        Ask AI
      </button>
    );
  }

  return (
    <aside
      aria-label="AI chat"
      className="flex h-screen w-[340px] shrink-0 flex-col border-l border-[var(--stroke)] bg-[var(--panel-strong)] shadow-[-1px_0_0_rgba(196,92,255,0.35)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--stroke)] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--magenta)] text-[var(--magenta)] shadow-[var(--glow-magenta)]">
            <Bot size={18} />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-[var(--text)]">
              AI Assistant
            </h2>
            <p className="text-xs text-[var(--muted)]">Add, edit, move or delete cards.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label="Close chat"
          title="Close chat"
          className={clsx(iconButtonClass, "hover:text-[var(--text)]")}
        >
          <PanelRightClose size={18} />
        </button>
      </div>

      <div ref={listRef} className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="mt-6 text-center text-sm leading-6 text-[var(--muted)]">
            Try &ldquo;Add a card to Backlog to plan the launch&rdquo; or
            &ldquo;Move everything in Review to Done&rdquo;.
          </p>
        )}
        {messages.map((message, index) => (
          <div
            key={index}
            data-testid={`chat-${message.role}`}
            className={clsx(
              "max-w-[85%] whitespace-pre-wrap rounded-md px-3 py-2 text-sm leading-5",
              message.role === "user"
                ? "self-end border border-[var(--cyan)] bg-[rgba(47,230,255,0.12)] text-[var(--text)]"
                : "self-start border border-[rgba(196,92,255,0.5)] bg-[rgba(196,92,255,0.1)] text-[var(--text)]"
            )}
          >
            {message.content}
          </div>
        ))}
        {isPending && (
          <div className="self-start rounded-md border border-[var(--stroke)] px-3 py-2 text-sm text-[var(--muted)] animate-pulse">
            Thinking...
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-[#ff4f6d]">
            {error}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-[var(--stroke)] p-3">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
          aria-label="Message"
          placeholder="Ask the AI about your board..."
          rows={2}
          className={clsx(inputClass, "resize-none")}
        />
        <button
          type="submit"
          disabled={isPending || !input.trim()}
          aria-label="Send"
          title="Send"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--magenta)] text-white shadow-[var(--glow-magenta)] transition hover:brightness-110 disabled:opacity-40 disabled:shadow-none"
        >
          <SendHorizontal size={16} />
        </button>
      </form>
    </aside>
  );
};
