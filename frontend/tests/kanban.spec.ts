import { expect, test, type Page } from "@playwright/test";
import { initialData } from "../src/lib/kanban";

test.beforeEach(async ({ page }) => {
  await page.request.post("/api/login", {
    data: { username: "user", password: "password" },
  });
  await page.request.put("/api/board", { data: initialData });
});

const waitForSave = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/board") && response.request().method() === "PUT"
  );

test("loads the kanban board", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card and it persists", async ({ page }) => {
  await page.goto("/");
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  const saved = waitForSave(page);
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await saved;
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();

  await page.reload();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
  await expect(firstColumn.getByText("Added via e2e.")).toBeVisible();
});

test("moves a card between columns and it persists", async ({ page }) => {
  await page.goto("/");
  // Close the chat so the whole board fits in the viewport for the drag.
  await page.getByRole("button", { name: "Close chat" }).click();
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  const saved = waitForSave(page);
  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await saved;
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();

  await page.reload();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

test("drops a card into the middle of an empty column", async ({ page }) => {
  // Empty In Progress while its neighbours keep their cards.
  await page.request.put("/api/board", {
    data: {
      ...initialData,
      columns: initialData.columns.map((column) =>
        column.id === "col-progress"
          ? { ...column, cardIds: [] }
          : column.id === "col-review"
            ? { ...column, cardIds: ["card-4", "card-5", "card-6"] }
            : column
      ),
    },
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Close chat" }).click();
  const cardBox = await page.getByTestId("card-card-3").boundingBox();
  const targetColumn = page.getByTestId("column-col-progress");
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  const saved = waitForSave(page);
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + columnBox.height / 2,
    { steps: 12 }
  );
  await page.mouse.up();
  await saved;
  await expect(targetColumn.getByTestId("card-card-3")).toBeVisible();
});

test("edits a card and it persists", async ({ page }) => {
  await page.goto("/");
  const card = page.getByTestId("card-card-2");
  await card.getByRole("button", { name: "Edit Gather customer signals", exact: true }).click();
  await card.getByLabel("Card title").fill("Edited in e2e");
  await card.getByLabel("Card details").fill("New details.");
  const saved = waitForSave(page);
  await card.getByRole("button", { name: /save/i }).click();
  await saved;

  await page.reload();
  await expect(card.getByText("Edited in e2e")).toBeVisible();
  await expect(card.getByText("New details.")).toBeVisible();
});

test("deletes a card and it persists", async ({ page }) => {
  await page.goto("/");
  const saved = waitForSave(page);
  await page.getByRole("button", { name: "Delete Ship marketing page", exact: true }).click();
  await saved;
  await expect(page.getByTestId("card-card-7")).toHaveCount(0);

  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await expect(page.getByTestId("card-card-7")).toHaveCount(0);
});

test("search filters cards and disables dragging", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Close chat" }).click();
  await page.getByLabel("Search cards").fill("roadmap");
  await expect(page.getByTestId("card-card-1")).toBeVisible();
  await expect(page.locator('[data-testid^="card-"]')).toHaveCount(1);

  // A drag attempt while filtering must not move the card or save.
  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "PUT") saves += 1;
  });
  const cardBox = await page.getByTestId("card-card-1").boundingBox();
  const columnBox = await page.getByTestId("column-col-review").boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(columnBox.x + columnBox.width / 2, columnBox.y + 120, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId("column-col-backlog").getByTestId("card-card-1")).toBeVisible();
  expect(saves).toBe(0);

  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.locator('[data-testid^="card-"]')).toHaveCount(8);
});

test("activity panel lists a change", async ({ page }) => {
  await page.goto("/");
  const saved = waitForSave(page);
  await page.getByRole("button", { name: "Delete Ship marketing page", exact: true }).click();
  await saved;

  await page.getByRole("button", { name: "Activity", exact: true }).click();
  const panel = page.getByRole("region", { name: "Activity" });
  await expect(panel.getByText('Deleted card "Ship marketing page" from Done').first()).toBeVisible();
  await panel.getByRole("button", { name: "Close activity" }).click();
  await expect(panel).toHaveCount(0);
});

test("creates and revokes an API token", async ({ page }) => {
  const name = `e2e-${Date.now()}`;
  await page.goto("/");
  await page.getByRole("button", { name: "API tokens", exact: true }).click();
  const panel = page.getByRole("region", { name: "API tokens" });
  await panel.getByLabel("Token name").fill(name);
  await panel.getByRole("button", { name: "Create" }).click();
  await expect(panel.getByTestId("new-token")).toHaveText(/^pm_/);
  await expect(panel.getByText(name, { exact: true })).toBeVisible();

  await panel.getByRole("button", { name: `Revoke ${name}` }).click();
  await expect(panel.getByText(name, { exact: true })).toHaveCount(0);

  // Opening the activity panel closes the tokens panel.
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(panel).toHaveCount(0);
});

test("renames a column and it persists", async ({ page }) => {
  await page.goto("/");
  const input = page.getByTestId("column-col-done").getByLabel("Column title");
  await input.fill("Shipped");
  const saved = waitForSave(page);
  await input.press("Enter");
  await saved;

  await page.reload();
  await expect(page.getByTestId("column-col-done").getByLabel("Column title")).toHaveValue("Shipped");
});

test("board is unchanged after logging out and back in", async ({ page }) => {
  await page.goto("/");
  const saved = waitForSave(page);
  await page.getByRole("button", { name: "Delete Ship marketing page", exact: true }).click();
  await saved;

  await page.getByRole("button", { name: /log out/i }).click();
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: /sign in/i }).click();

  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await expect(page.getByTestId("card-card-7")).toHaveCount(0);
  await expect(page.getByTestId("card-card-1")).toBeVisible();
});
