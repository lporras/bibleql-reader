import { test, expect } from "@playwright/test";
import { launchApp, bibleqlRequests } from "./helpers";

test("opens formatted publisher material without selecting a verse or importing active HTML", async ({ page }) => {
  await launchApp(page, "#/read/GEN/1/ai");
  const intro = page.getByRole("button", { name: /Book introduction|Introducción al libro/ });
  await intro.click();
  await expect(page.getByRole("dialog")).toContainText("About Genesis");
  await page.keyboard.press("Escape");
  await expect(intro).toBeFocused();
  const button = page.locator('p[data-verse] button[aria-haspopup="dialog"]');
  await button.click();
  await expect(page.locator("[role=dialog] strong")).toHaveText("Study text");
  await expect(page.locator("[role=dialog] img, [role=dialog] [onclick]")).toHaveCount(0);
  await expect(page.locator('p[data-verse="1"]')).toHaveAttribute("data-sel", "off");
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await button.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(bibleqlRequests(page).some(({ query }) => query.includes("studyNoteHtml"))).toBe(true);
});

test("keeps the note inside a small viewport without moving the next verse", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await launchApp(page, "#/read/GEN/1/ai");
  const next = page.locator('p[data-verse="2"]');
  await expect(next).toBeVisible();
  const before = await next.boundingBox();
  await page.locator('p[data-verse] button[aria-haspopup="dialog"]').click();
  await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
  expect((await next.boundingBox())?.y).toBe(before?.y);
});

test("opens the note for the selected translation in compare mode", async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await launchApp(page, "#/read/GEN/1/ai");
  await page.getByTitle(/^(Compare|Comparar)$/).click();
  const buttons = page.locator('p[data-verse] button[aria-haspopup="dialog"]');
  await expect(buttons).toHaveCount(2);
  await buttons.last().click();
  const note = page.getByRole("dialog");
  await expect(note).toContainText("Nota en español");
  await note.getByRole("button").click();
  await expect(buttons.last()).toBeFocused();
  await buttons.first().click();
  await expect(note).toContainText("Study text");
});
