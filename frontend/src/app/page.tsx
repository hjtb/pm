"use client";

import { useEffect, useState } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { LoginForm } from "@/components/LoginForm";
import { getMe, logout } from "@/lib/api";

export default function Home() {
  const [username, setUsername] = useState<string | null | undefined>(undefined);
  const [unreachable, setUnreachable] = useState(false);

  useEffect(() => {
    getMe().then(setUsername, () => setUnreachable(true));
  }, []);

  const handleLogout = async () => {
    await logout();
    setUsername(null);
  };

  if (unreachable) {
    return (
      <p role="alert" className="p-12 text-sm font-semibold text-[var(--secondary-purple)]">
        Could not reach the server. Reload the page to try again.
      </p>
    );
  }
  if (username === undefined) {
    return null;
  }
  if (username === null) {
    return <LoginForm onLogin={setUsername} />;
  }
  return <KanbanBoard onLogout={handleLogout} />;
}
