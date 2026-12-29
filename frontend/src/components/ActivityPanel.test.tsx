import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActivityPanel } from "@/components/ActivityPanel";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ActivityPanel", () => {
  it("lists entries with their source", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json([
          { created_at: "2026-12-29T10:00:00Z", source: "ai", summary: 'Added card "A" to Backlog' },
          { created_at: "2026-12-29T09:00:00Z", source: "user", summary: 'Renamed column "Done" to "Shipped"' },
        ])
      )
    );
    render(<ActivityPanel onClose={() => {}} />);
    expect(await screen.findByText('Added card "A" to Backlog')).toBeInTheDocument();
    expect(screen.getByText('Renamed column "Done" to "Shipped"')).toBeInTheDocument();
    expect(screen.getByText(/^AI \//)).toBeInTheDocument();
    expect(screen.getByText(/^You \//)).toBeInTheDocument();
  });

  it("shows an empty state and closes", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
    const onClose = vi.fn();
    render(<ActivityPanel onClose={onClose} />);
    expect(await screen.findByText("No changes yet.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close activity" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows an error when loading fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })));
    render(<ActivityPanel onClose={() => {}} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
  });
});
