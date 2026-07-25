import { test, expect, type Page } from "@playwright/test";

const STEP_DELAY_MS = Number(process.env.STEP_DELAY_MS ?? "350");

async function stepDelay(page: Page) {
  if (STEP_DELAY_MS > 0) {
    await page.waitForTimeout(STEP_DELAY_MS);
  }
}

test("clear completed todos", async ({ page }) => {
  await page.goto("http://localhost:4173");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await stepDelay(page);

  await page.getByTestId("todo-input").fill("Task A");
  await stepDelay(page);
  await page.getByTestId("add-button").click();
  await stepDelay(page);

  await page.getByTestId("todo-input").fill("Task B");
  await stepDelay(page);
  await page.getByTestId("add-button").click();
  await stepDelay(page);

  await page.locator('li:has-text("Task A") input[data-role="toggle"]').click();
  await stepDelay(page);
  await page.locator('li:has-text("Task B") input[data-role="toggle"]').click();
  await stepDelay(page);

  await page.getByTestId("clear-completed").click();
  await stepDelay(page);

  await expect(page.getByText("Task A")).toHaveCount(0);
  await expect(page.getByText("Task B")).toHaveCount(0);
  await expect(page.getByText("No todos yet.")).toBeVisible();
});
