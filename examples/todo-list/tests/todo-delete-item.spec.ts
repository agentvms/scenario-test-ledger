import { test, expect, type Page } from "@playwright/test";

const STEP_DELAY_MS = Number(process.env.STEP_DELAY_MS ?? "350");

async function stepDelay(page: Page) {
  if (STEP_DELAY_MS > 0) {
    await page.waitForTimeout(STEP_DELAY_MS);
  }
}

test("delete a todo", async ({ page }) => {
  await page.goto("http://localhost:4173");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await stepDelay(page);

  await page.getByTestId("todo-input").fill("Call dentist");
  await stepDelay(page);
  await page.getByTestId("add-button").click();
  await stepDelay(page);

  const todoItem = page.locator('li[data-testid="todo-item"]', {
    hasText: "Call dentist",
  });
  await expect(todoItem).toBeVisible();
  await stepDelay(page);

  await todoItem.getByRole("button", { name: "Delete" }).click();
  await stepDelay(page);

  await expect(todoItem).toHaveCount(0);
  await expect(page.getByText("No todos yet.")).toBeVisible();
});
