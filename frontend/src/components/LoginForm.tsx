import { useState, type FormEvent } from "react";
import { login, signup } from "@/lib/api";
import { inputClass } from "@/components/KanbanCard";

type LoginFormProps = {
  onLogin: (username: string) => void;
};

export const LoginForm = ({ onLogin }: LoginFormProps) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSignUp) {
      const message = await signup(username, password);
      if (message) {
        setError(message);
      } else {
        onLogin(username);
      }
    } else if (await login(username, password)) {
      onLogin(username);
    } else {
      setError("Invalid username or password");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-lg border border-[var(--cyan)] bg-[var(--panel-strong)] p-8 shadow-[0_0_40px_-8px_rgba(47,230,255,0.6)]"
      >
        <div className="text-center">
          <h1 className="font-display text-2xl font-bold uppercase tracking-[0.25em] text-[var(--text)] [text-shadow:0_0_12px_rgba(47,230,255,0.8)]">
            Kanban Studio
          </h1>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.35em] text-[var(--muted)]">
            {isSignUp ? "Create your account" : "Enter the grid"}
          </p>
        </div>
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Username"
          aria-label="Username"
          autoComplete="username"
          className={inputClass}
          required
        />
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Password"
          aria-label="Password"
          autoComplete={isSignUp ? "new-password" : "current-password"}
          className={inputClass}
          required
        />
        {error && (
          <p role="alert" className="text-sm font-semibold text-[#ff4f6d]">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="w-full rounded-md bg-[var(--magenta)] py-2 font-display text-xs font-semibold uppercase tracking-[0.3em] text-white shadow-[var(--glow-magenta)] transition hover:brightness-110"
        >
          {isSignUp ? "Sign up" : "Sign in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setIsSignUp(!isSignUp);
            setError("");
          }}
          className="w-full text-xs font-semibold uppercase tracking-[0.2em] text-[var(--cyan)] hover:underline"
        >
          {isSignUp ? "Have an account? Log in" : "New here? Create an account"}
        </button>
      </form>
    </main>
  );
};
