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
  await note.getByRole("button", { name: /^(Close|Cerrar)$/ }).click();
  await expect(buttons.last()).toBeFocused();
  await buttons.first().click();
  await expect(note).toContainText("Study text");
});

test("follows a study reference in the current translation and highlights the whole range", async ({ page }) => {
  await launchApp(page, "#/read/GEN/1/ai");
  await page.locator('p[data-verse] button[aria-haspopup="dialog"]').click();
  await page.getByRole("link", { name: "Deuteronomio 3:18–20" }).click();
  await expect(page).toHaveURL(/#\/read\/DEU\/3\/ai\?from=18&to=20$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('p[data-hl="on"]')).toHaveCount(3);
  await expect(page.locator('p[data-verse="17"]')).toHaveAttribute("data-hl", "off");

  // The note belongs to verse 19, even though the highlighted range starts at 18.
  await page.locator('p[data-verse="19"] button[aria-haspopup="dialog"]').click();
  await page.getByRole("link", { name: "Juan 3:16" }).click();
  await expect(page).toHaveURL(/#\/read\/JHN\/3\/ai\?from=16&to=16$/);
  await page.getByRole("button", { name: /^(Back to|Volver a) .* 3:19$/ }).click();
  await expect(page).toHaveURL(/#\/read\/DEU\/3\/ai\?from=19&to=19$/);
  await expect(page.locator('p[data-verse="19"]')).toHaveAttribute("data-hl", "on");
  const back = page.getByRole("button", { name: /^(Back to|Volver a) .* 1:1$/ });
  await back.click();
  await expect(page).toHaveURL(/#\/read\/GEN\/1\/ai\?from=1&to=1$/);
  await expect(page.locator('p[data-verse="1"]')).toHaveAttribute("data-hl", "on");
  await expect(back).toHaveCount(0);
});

test("opens a comma-separated verse independently and returns to the note's verse", async ({ page }) => {
  await launchApp(page, "#/read/GEN/1/ai");
  await page.locator('p[data-verse] button[aria-haspopup="dialog"]').click();
  await expect(page.getByRole("link", { name: "Juan 1:1–3" })).toHaveAttribute("href", /JHN\/1\/ai\?from=1&to=3$/);
  await page.getByRole("link", { name: "14", exact: true }).click();
  await expect(page).toHaveURL(/#\/read\/JHN\/1\/ai\?from=14&to=14$/);
  await expect(page.locator('p[data-hl="on"]')).toHaveAttribute("data-verse", "14");
  await page.getByRole("button", { name: /^(Back to|Volver a) .* 1:1$/ }).click();
  await expect(page).toHaveURL(/#\/read\/GEN\/1\/ai\?from=1&to=1$/);
});

test("returns to the exact introduction link after following a reference", async ({ page }) => {
  await launchApp(page, "#/read/GEN/1/ai");
  await page.getByRole("button", { name: /Book introduction|Introducción al libro/ }).click();
  const link = page.getByRole("link", { name: "14", exact: true });
  await link.click();
  await expect(page).toHaveURL(/#\/read\/JHN\/1\/ai\?from=14&to=14$/);
  const back = page.getByRole("button", { name: /^(Back to|Volver a) .* (Genesis|Génesis)$/ });
  await back.click();
  await expect(page).toHaveURL(/#\/read\/GEN\/1\/ai$/);
  await expect(link).toBeFocused();
  await expect(back).toHaveCount(0);
});

test("returns directly to the original chapter and range with the introduction closed", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await launchApp(page, "#/read/GEN/1/ai?from=1&to=2");
  const intro = page.getByRole("button", { name: /Book introduction|Introducción al libro/ });
  await intro.click();
  await page.getByRole("link", { name: "14", exact: true }).click();
  await expect(page).toHaveURL(/#\/read\/JHN\/1\/ai\?from=14&to=14$/);
  await page.getByRole("button", { name: /^(Back to Genesis|Volver a Génesis) 1$/ }).click();
  await expect(page).toHaveURL(/#\/read\/GEN\/1\/ai\?from=1&to=2$/);
  await expect(intro).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator('p[data-hl="on"]')).toHaveCount(2);
});

test("follows outline ranges across chapters and returns to the introduction", async ({ page }) => {
  await launchApp(page, "#/read/GEN/1/ai");
  await page.getByRole("button", { name: /Book introduction|Introducción al libro/ }).click();
  const range = page.getByRole("link", { name: "Génesis 1:1–2:3" });
  await range.click();
  await expect(page.locator('p[data-hl="on"]')).toHaveCount(2);
  await page.getByRole("button", { name: /Next chapter|Capítulo siguiente/ }).click();
  await expect(page.locator('p[data-hl="on"]')).toHaveCount(3);
  await expect(page.locator('p[data-verse="4"]')).toHaveAttribute("data-hl", "off");
  await page.getByRole("button", { name: /^(Back to|Volver a) .* (Genesis|Génesis)$/ }).click();
  await expect(range).toBeFocused();
  await page.getByRole("link", { name: "Génesis 5–9" }).click();
  await expect(page).toHaveURL(/#\/read\/GEN\/5\/ai\?startChapter=5&endChapter=9$/);
  await expect(page.locator('p[data-verse="1"]')).toContainText("Genealogy");
  await expect(page.locator('p[data-hl="on"]')).toHaveCount(0);
});
