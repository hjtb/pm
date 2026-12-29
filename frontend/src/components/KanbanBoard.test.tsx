import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { initialData, type BoardData } from "@/lib/kanban";

let fetchMock: ReturnType<typeof vi.fn>;

const savedBoards = (): BoardData[] =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PUT")
    .map(([, init]) => JSON.parse(init.body));

const lastSaved = () => savedBoards().at(-1)!;

const renderBoard = async () => {
  render(<KanbanBoard onLogout={() => {}} />);
  await screen.findAllByTestId(/column-/i);
};

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

beforeEach(() => {
  fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === "PUT" ? Response.json(JSON.parse(init.body as string)) : Response.json(initialData)
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("KanbanBoard", () => {
  it("shows loading, then the board from the API", async () => {
    render(<KanbanBoard onLogout={() => {}} />);
    expect(screen.getByText(/loading board/i)).toBeInTheDocument();
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledWith("/api/board");
    expect(savedBoards()).toHaveLength(0);
  });

  it("filters cards by search text and clears the filter", async () => {
    await renderBoard();
    await userEvent.type(screen.getByLabelText("Search cards"), "SIGNALS");
    expect(screen.getByTestId("card-card-2")).toBeInTheDocument();
    expect(screen.queryByTestId("card-card-1")).not.toBeInTheDocument();
    expect(within(getFirstColumn()).getByTitle("1 cards")).toBeInTheDocument();
    expect(within(screen.getByTestId("column-col-done")).getByText("No matches")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByTestId("card-card-1")).toBeInTheDocument();
    expect(within(getFirstColumn()).getByTitle("2 cards")).toBeInTheDocument();
    expect(savedBoards()).toHaveLength(0);
  });

  it("renames a column on blur and saves it", async () => {
    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(savedBoards()).toHaveLength(0);

    await userEvent.tab();
    expect(input).toHaveValue("New Name");
    expect(lastSaved().columns[0].title).toBe("New Name");
  });

  it("renames a column on Enter", async () => {
    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Ideas{Enter}");
    expect(lastSaved().columns[0].title).toBe("Ideas");
  });

  it("restores an empty column title without saving", async () => {
    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.tab();
    expect(input).toHaveValue("Backlog");
    expect(savedBoards()).toHaveLength(0);
  });

  it("adds and removes a card, saving each change", async () => {
    await renderBoard();
    const column = getFirstColumn();
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column).getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();
    const added = lastSaved();
    const newId = added.columns[0].cardIds.at(-1)!;
    expect(added.cards[newId]).toEqual({ id: newId, title: "New card", details: "Notes" });

    await userEvent.click(
      within(column).getByRole("button", { name: "Delete New card" })
    );
    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
    expect(lastSaved().cards[newId]).toBeUndefined();
    expect(lastSaved().columns[0].cardIds).not.toContain(newId);
  });

  it("edits a card and saves it", async () => {
    await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );

    const titleInput = within(card).getByLabelText("Card title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Updated title");
    const detailsInput = within(card).getByLabelText("Card details");
    await userEvent.clear(detailsInput);
    await userEvent.type(detailsInput, "Updated details");
    await userEvent.click(within(card).getByRole("button", { name: /save/i }));

    expect(within(card).getByText("Updated title")).toBeInTheDocument();
    expect(within(card).getByText("Updated details")).toBeInTheDocument();
    expect(lastSaved().cards["card-1"]).toEqual({
      id: "card-1",
      title: "Updated title",
      details: "Updated details",
    });
  });

  it("cancels editing a card without saving", async () => {
    await renderBoard();
    const card = screen.getByTestId("card-card-1");
    await userEvent.click(
      within(card).getByRole("button", { name: /edit align roadmap themes/i })
    );

    const titleInput = within(card).getByLabelText("Card title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Discarded");
    await userEvent.click(within(card).getByRole("button", { name: /cancel/i }));

    expect(within(card).getByText("Align roadmap themes")).toBeInTheDocument();
    expect(within(card).queryByText("Discarded")).not.toBeInTheDocument();
    expect(savedBoards()).toHaveLength(0);
  });

  it("shows an error when a save fails, and clears it after a later save works", async () => {
    await renderBoard();
    fetchMock.mockImplementationOnce(async () => new Response(null, { status: 401 }));
    const titleInput = () => within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(titleInput());
    await userEvent.type(titleInput(), "Ideas{Enter}");
    expect(
      await screen.findByText(/could not be saved/i, { selector: "[role=alert]" })
    ).toBeInTheDocument();

    await userEvent.clear(titleInput());
    await userEvent.type(titleInput(), "Ideas again{Enter}");
    await waitFor(() =>
      expect(screen.queryByText(/could not be saved/i)).not.toBeInTheDocument()
    );
  });

  it("sends saves one at a time, in order", async () => {
    await renderBoard();
    let finishFirstSave!: () => void;
    fetchMock.mockImplementationOnce(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          finishFirstSave = () => resolve(Response.json(JSON.parse(init!.body as string)));
        })
    );

    await userEvent.click(screen.getByRole("button", { name: "Delete Align roadmap themes" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Gather customer signals" }));
    expect(savedBoards()).toHaveLength(1);

    finishFirstSave();
    await waitFor(() => expect(savedBoards()).toHaveLength(2));
    expect(savedBoards()[0].cards["card-2"]).toBeDefined();
    expect(savedBoards()[1].cards["card-2"]).toBeUndefined();
  });

  it("shows an error when the board cannot be loaded", async () => {
    fetchMock.mockImplementationOnce(async () => new Response(null, { status: 500 }));
    render(<KanbanBoard onLogout={() => {}} />);
    expect(
      await screen.findByText(/could not be loaded/i, { selector: "[role=alert]" })
    ).toBeInTheDocument();
    expect(screen.queryByText(/loading board/i)).not.toBeInTheDocument();
  });

  it("saves empty details as empty and shows a placeholder", async () => {
    await renderBoard();
    const column = getFirstColumn();
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "No notes");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    const added = lastSaved();
    const newId = added.columns[0].cardIds.at(-1)!;
    expect(added.cards[newId].details).toBe("");
    const card = screen.getByTestId(`card-${newId}`);
    expect(within(card).getByText("No details yet.")).toBeInTheDocument();

    await userEvent.click(within(card).getByRole("button", { name: "Edit No notes" }));
    expect(within(card).getByLabelText("Card details")).toHaveValue("");
  });
});
