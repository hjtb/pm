import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TokensPanel } from "@/components/TokensPanel";

const existing = { id: 1, name: "Laptop", created_at: "2026-12-29T09:00:00Z" };

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const { name } = JSON.parse(init.body as string);
      return Response.json({ id: 2, name, created_at: "2026-12-29T10:00:00Z", token: "pm_secret" });
    }
    if (init?.method === "DELETE") {
      return Response.json({ ok: true });
    }
    return Response.json([existing]);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TokensPanel", () => {
  it("lists tokens and shows a new token once with the add command", async () => {
    render(<TokensPanel onClose={() => {}} />);
    expect(await screen.findByText("Laptop")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Token name"), "Claude Code");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));

    expect(await screen.findByTestId("new-token")).toHaveTextContent("pm_secret");
    expect(screen.getByText(/claude mcp add --transport http pm http:\/\/localhost:8000\/mcp\//)).toHaveTextContent(
      "Authorization: Bearer pm_secret"
    );
    expect(screen.getByText("Claude Code")).toBeInTheDocument();
    expect(screen.getByLabelText("Token name")).toHaveValue("");
  });

  it("revokes a token", async () => {
    render(<TokensPanel onClose={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Revoke Laptop" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/tokens/1", { method: "DELETE" });
    expect(screen.queryByText("Laptop")).not.toBeInTheDocument();
    expect(screen.getByText("No tokens yet.")).toBeInTheDocument();
  });

  it("shows an error when creating fails", async () => {
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
      init?.method === "POST" ? new Response(null, { status: 500 }) : Response.json([])
    );
    render(<TokensPanel onClose={() => {}} />);
    await userEvent.type(await screen.findByLabelText("Token name"), "X");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be created");
  });
});
