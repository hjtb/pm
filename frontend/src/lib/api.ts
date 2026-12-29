import type { BoardData } from "@/lib/kanban";

export const getMe = async (): Promise<string | null> => {
  const response = await fetch("/api/me");
  if (!response.ok) {
    return null;
  }
  const data = await response.json();
  return data.username;
};

export const login = async (username: string, password: string) => {
  const response = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return response.ok;
};

// Returns an error message, or null on success (the new user is signed in).
export const signup = async (username: string, password: string) => {
  const response = await fetch("/api/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (response.ok) {
    return null;
  }
  if (response.status === 409) {
    return "That username is taken";
  }
  return "Use 3-32 letters, numbers, _ or - for the username and at least 8 characters for the password";
};

export const logout = async () => {
  await fetch("/api/logout", { method: "POST" });
};

export const getBoard = async (): Promise<BoardData> => {
  const response = await fetch("/api/board");
  if (!response.ok) {
    throw new Error(`Failed to load board: ${response.status}`);
  }
  return response.json();
};

export const saveBoard = async (board: BoardData) => {
  const response = await fetch("/api/board", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(board),
  });
  if (!response.ok) {
    throw new Error(`Failed to save board: ${response.status}`);
  }
};

export type ActivityEntry = {
  created_at: string;
  source: "user" | "ai" | "mcp";
  summary: string;
};

export const getActivity = async (): Promise<ActivityEntry[]> => {
  const response = await fetch("/api/activity");
  if (!response.ok) {
    throw new Error(`Failed to load activity: ${response.status}`);
  }
  return response.json();
};

export type ApiToken = { id: number; name: string; created_at: string };

export const getTokens = async (): Promise<ApiToken[]> => {
  const response = await fetch("/api/tokens");
  if (!response.ok) {
    throw new Error(`Failed to load tokens: ${response.status}`);
  }
  return response.json();
};

// The returned token value is shown once; the server keeps only its hash.
export const createToken = async (name: string): Promise<ApiToken & { token: string }> => {
  const response = await fetch("/api/tokens", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) {
    throw new Error(`Failed to create token: ${response.status}`);
  }
  return response.json();
};

export const deleteToken = async (id: number) => {
  const response = await fetch(`/api/tokens/${id}`, { method: "DELETE" });
  if (!response.ok) {
    throw new Error(`Failed to revoke token: ${response.status}`);
  }
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

export const sendChat = async (
  message: string,
  history: ChatMessage[]
): Promise<{ reply: string; board: BoardData | null }> => {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
  });
  if (!response.ok) {
    throw new Error(`Chat failed: ${response.status}`);
  }
  return response.json();
};
