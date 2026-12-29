import { useEffect, useState, type FormEvent } from "react";
import { Copy, Trash2, X } from "lucide-react";
import { createToken, deleteToken, getTokens, type ApiToken } from "@/lib/api";
import { iconButtonClass, inputClass } from "@/components/KanbanCard";

const MCP_URL = "http://localhost:8000/mcp/";

const addCommand = (token: string) =>
  `claude mcp add --transport http pm ${MCP_URL} --header "Authorization: Bearer ${token}"`;

type TokensPanelProps = {
  onClose: () => void;
};

export const TokensPanel = ({ onClose }: TokensPanelProps) => {
  const [tokens, setTokens] = useState<ApiToken[] | null>(null);
  const [name, setName] = useState("");
  const [newToken, setNewToken] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getTokens().then(setTokens, () => setError("Tokens could not be loaded."));
  }, []);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const { token, ...created } = await createToken(name.trim());
      setTokens([...(tokens ?? []), created]);
      setNewToken(token);
      setName("");
      setError("");
    } catch {
      setError("The token could not be created.");
    }
  };

  const handleRevoke = async (id: number) => {
    try {
      await deleteToken(id);
      setTokens((tokens ?? []).filter((token) => token.id !== id));
      setError("");
    } catch {
      setError("The token could not be revoked.");
    }
  };

  return (
    <section
      aria-label="API tokens"
      className="fixed right-4 top-16 z-30 flex max-h-[80vh] w-[380px] flex-col rounded-lg border border-[var(--cyan)] bg-[var(--panel-strong)] shadow-[0_0_30px_-8px_rgba(47,230,255,0.6)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-[var(--stroke)] px-4 py-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-[0.25em] text-[var(--cyan)]">
          API tokens
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close API tokens"
          className={`${iconButtonClass} hover:text-[var(--cyan)]`}
        >
          <X size={14} />
        </button>
      </div>
      <div className="space-y-4 overflow-y-auto px-4 py-3 text-sm">
        <p className="text-[var(--muted)]">
          Tokens let AI tools use your board through the MCP server at{" "}
          <code className="text-[var(--cyan)]">{MCP_URL}</code>.
        </p>
        <form onSubmit={handleCreate} className="flex gap-2">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Token name"
            aria-label="Token name"
            maxLength={64}
            className={inputClass}
            required
          />
          <button
            type="submit"
            className="shrink-0 rounded-md bg-[var(--magenta)] px-3 font-display text-xs font-semibold uppercase tracking-[0.2em] text-white shadow-[var(--glow-magenta)] transition hover:brightness-110"
          >
            Create
          </button>
        </form>
        {error && (
          <p role="alert" className="font-semibold text-[var(--magenta)]">
            {error}
          </p>
        )}
        {newToken && (
          <div className="space-y-2 rounded-md border border-[var(--gold)] p-3">
            <p className="font-semibold text-[var(--gold)]">
              Copy this token now. It will not be shown again.
            </p>
            <div className="flex items-center gap-2">
              <code data-testid="new-token" className="min-w-0 flex-1 break-all text-[var(--text)]">
                {newToken}
              </code>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(newToken)}
                aria-label="Copy token"
                title="Copy token"
                className={`${iconButtonClass} hover:text-[var(--cyan)]`}
              >
                <Copy size={14} />
              </button>
            </div>
            <p className="text-[var(--muted)]">Add it to Claude Code:</p>
            <code className="block break-all text-xs text-[var(--text)]">{addCommand(newToken)}</code>
          </div>
        )}
        {tokens && tokens.length === 0 && <p className="text-[var(--muted)]">No tokens yet.</p>}
        {tokens && tokens.length > 0 && (
          <ul className="space-y-2">
            {tokens.map((token) => (
              <li key={token.id} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[var(--text)]">{token.name}</p>
                  <p className="text-xs text-[var(--muted)]">
                    Created {new Date(token.created_at).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevoke(token.id)}
                  aria-label={`Revoke ${token.name}`}
                  title="Revoke"
                  className={`${iconButtonClass} hover:text-[#ff4f6d]`}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
