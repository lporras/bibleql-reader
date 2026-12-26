import { test, expect } from "@playwright/test";
import { launchApp, bibleqlRequests } from "./helpers";

test("opens formatted publisher material without selecting a verse or importing active HTML", async ({ page }) => {
  await launchApp(page, "#/read/GEN/1/ai");
  const summaries = page.locator("details > summary");
  await expect(summaries).toHaveCount(2);
  await summaries.first().click();
  await expect(page.getByText("About Genesis")).toBeVisible();
  await summaries.last().click();
  await expect(page.locator("details strong")).toHaveText("Study text");
  await expect(page.locator("details img, details [onclick]")).toHaveCount(0);
  await expect(page.locator('p[data-verse="1"]')).toHaveAttribute("data-sel", "off");
  expect(bibleqlRequests(page).some(({ query }) => query.includes("studyNoteHtml"))).toBe(true);
});
