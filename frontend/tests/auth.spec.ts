import { expect, test, type Page } from "@playwright/test";

const signIn = async (page: Page, password: string) => {
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
};

test("shows the login form when signed out", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("rejects a wrong password", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "wrong");
  await expect(
    page.getByRole("alert").filter({ hasText: "Invalid username or password" })
  ).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("signs up a new user, who can log back in", async ({ page }) => {
  // Accounts persist in the container's volume, so use a fresh name each run.
  const username = `e2e-${Date.now()}`;
  await page.goto("/");
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("secret-pass");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

  await page.getByRole("button", { name: /log out/i }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("secret-pass");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("signs in, stays signed in on reload, and logs out", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "password");
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

  await page.getByRole("button", { name: /log out/i }).click();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
});
