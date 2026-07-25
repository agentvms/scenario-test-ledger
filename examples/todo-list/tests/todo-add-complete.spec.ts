import { test, expect, type Page } from "@playwright/test";

const STEP_DELAY_MS = Number(process.env.STEP_DELAY_MS ?? "350");

async function stepDelay(page: Page) {
  if (STEP_DELAY_MS > 0) {
    await page.waitForTimeout(STEP_DELAY_MS);
  }
}

test("add and complete a todo", async ({ page }) => {
  await page.goto("http://localhost:4173");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await stepDelay(page);

  await page.getByTestId("todo-input").fill("Buy milk");
  await stepDelay(page);
  await page.getByTestId("add-button").click();
  await stepDelay(page);

  const todoItem = page.locator('li[data-testid="todo-item"]', {
    hasText: "Buy milk",
  });
  await expect(todoItem).toBeVisible();
  await expect(page.getByTestId("items-left")).toHaveText("1 item left");
  await stepDelay(page);

  await todoItem.locator('input[data-role="toggle"]').check();
  await stepDelay(page);

  await expect(todoItem).toHaveClass(/completed/);
  await expect(page.getByTestId("items-left")).toHaveText("0 items left");
});
