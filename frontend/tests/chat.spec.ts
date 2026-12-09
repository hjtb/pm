import { expect, test } from "@playwright/test";
import { initialData } from "../src/lib/kanban";

test.beforeEach(async ({ page }) => {
  await page.request.post("/api/login", {
    data: { username: "user", password: "password" },
  });
  await page.request.put("/api/board", { data: initialData });
});

test("chat reply updates the board", async ({ page }) => {
  const updated = structuredClone(initialData);
  updated.columns[3].title = "QA";
  updated.cards["card-ai"] = { id: "card-ai", title: "Added by AI", details: "From chat" };
  updated.columns[0].cardIds.push("card-ai");

  let requestBody: unknown;
  await page.route("/api/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({ json: { reply: "Added the card and renamed Review.", board: updated } });
  });

  await page.goto("/");
  const chat = page.getByRole("complementary", { name: "AI chat" });
  await chat.getByLabel("Message").fill("Add a card and rename Review to QA");
  await chat.getByRole("button", { name: "Send" }).click();

  await expect(chat.getByText("Added the card and renamed Review.")).toBeVisible();
  expect(requestBody).toEqual({ message: "Add a card and rename Review to QA", history: [] });
  await expect(page.getByTestId("column-col-backlog").getByText("Added by AI")).toBeVisible();
  await expect(page.getByTestId("column-col-review").getByLabel("Column title")).toHaveValue("QA");
});

test("chat can be closed and reopened", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(page.getByLabel("Message")).toHaveCount(0);
  await page.getByRole("button", { name: "Ask AI" }).click();
  await expect(page.getByLabel("Message")).toBeVisible();
});
