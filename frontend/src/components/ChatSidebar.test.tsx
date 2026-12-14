import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { initialData, type BoardData } from "@/lib/kanban";

type ChatResult = { reply: string; board: BoardData | null } | "error";

let chatResults: ChatResult[];
let fetchMock: ReturnType<typeof vi.fn>;

const chatBodies = () =>
  fetchMock.mock.calls
    .filter(([url]) => url === "/api/chat")
    .map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  chatResults = [];
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/chat") {
      const result = chatResults.shift()!;
      return result === "error"
        ? new Response(null, { status: 500 })
        : Response.json(result);
    }
    return init?.method === "PUT"
      ? Response.json(JSON.parse(init.body as string))
      : Response.json(initialData);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const renderBoard = async () => {
  render(<KanbanBoard onLogout={() => {}} />);
  await screen.findAllByTestId(/column-/i);
};

const sendMessage = async (text: string) => {
  await userEvent.type(screen.getByLabelText("Message"), text);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
};

describe("ChatSidebar", () => {
  it("sends a message and shows the reply", async () => {
    chatResults.push({ reply: "Hello! How can I help?", board: null });
    await renderBoard();
    await sendMessage("Hi there");

    expect(screen.getByTestId("chat-user")).toHaveTextContent("Hi there");
    expect(await screen.findByTestId("chat-assistant")).toHaveTextContent(
      "Hello! How can I help?"
    );
    expect(screen.getByLabelText("Message")).toHaveValue("");
    expect(chatBodies()).toEqual([{ message: "Hi there", history: [] }]);
  });

  it("sends the conversation history with later messages", async () => {
    chatResults.push({ reply: "First answer", board: null });
    chatResults.push({ reply: "Second answer", board: null });
    await renderBoard();
    await sendMessage("First question");
    await screen.findByText("First answer");
    await sendMessage("Second question");
    await screen.findByText("Second answer");

    expect(chatBodies()[1]).toEqual({
      message: "Second question",
      history: [
        { role: "user", content: "First question" },
        { role: "assistant", content: "First answer" },
      ],
    });
  });

  it("sends on Enter", async () => {
    chatResults.push({ reply: "Got it", board: null });
    await renderBoard();
    await userEvent.type(screen.getByLabelText("Message"), "Quick one{Enter}");
    expect(await screen.findByText("Got it")).toBeInTheDocument();
  });

  it("updates the board when the AI returns one, without saving it again", async () => {
    const updated: BoardData = structuredClone(initialData);
    updated.columns[4].title = "Shipped";
    updated.cards["card-ai"] = { id: "card-ai", title: "Added by AI", details: "From chat" };
    updated.columns[0].cardIds.push("card-ai");
    chatResults.push({ reply: "Done", board: updated });

    await renderBoard();
    await sendMessage("Rename Done and add a card");
    await screen.findByText("Done", { selector: "[data-testid=chat-assistant]" });

    const firstColumn = screen.getByTestId("column-col-backlog");
    expect(within(firstColumn).getByText("Added by AI")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("column-col-done")).getByLabelText("Column title")
    ).toHaveValue("Shipped");
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("shows an error when the request fails", async () => {
    chatResults.push("error");
    await renderBoard();
    await sendMessage("Hello");
    expect(await screen.findByRole("alert")).toHaveTextContent(/something went wrong/i);
  });

  it("closes and reopens", async () => {
    await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: "Close chat" }));
    expect(screen.queryByLabelText("Message")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    expect(screen.getByLabelText("Message")).toBeInTheDocument();
  });

  it("locks the board while waiting for the AI", async () => {
    let respond!: (response: Response) => void;
    await renderBoard();
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (respond = resolve))
    );
    await sendMessage("Move a card");

    const columns = screen.getByTestId("board-columns");
    expect(columns).toHaveAttribute("inert");
    expect(columns).toHaveAttribute("aria-busy", "true");

    respond(Response.json({ reply: "All done", board: null }));
    await screen.findByText("All done");
    expect(columns).not.toHaveAttribute("inert");
    expect(columns).toHaveAttribute("aria-busy", "false");
  });

  it("waits for a pending board save before sending a message", async () => {
    chatResults.push({ reply: "Saw your change", board: null });
    await renderBoard();
    let finishSave!: () => void;
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (finishSave = () => resolve(Response.json({}))))
    );

    await userEvent.click(screen.getByRole("button", { name: "Delete Align roadmap themes" }));
    await sendMessage("What changed?");
    expect(chatBodies()).toHaveLength(0);

    finishSave();
    expect(await screen.findByText("Saw your change")).toBeInTheDocument();
    expect(chatBodies()).toHaveLength(1);
  });
});
