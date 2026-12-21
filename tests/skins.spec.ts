import { expect, test } from "@playwright/test";

// Skin art and icons are not in the repo (the site loads them from the assets repo), so serve a 1x1 image instead.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
test.beforeEach(async ({ page }) => {
  await page.route(/\/skin-(art|icon)\//, (r) => r.fulfill({ contentType: "image/png", body: PIXEL }));
});

test("skins page lists every skin with its units and opens the art", async ({ page }) => {
  await page.goto("/skins");
  await expect(page.locator("h1")).toHaveText("Skins");
  const cards = page.locator(".aigis-skin-card");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(40);

  // skin 1 is shared by several Nanaly cards
  const nanaly = page.locator("#skin-1");
  await expect(nanaly).toContainText("白きレースガール ナナリー");
  await expect(nanaly).toContainText("玉藻後");
  await expect(nanaly.locator('a[href="/units/29?tab=skins"]')).toHaveCount(1);
  await expect(nanaly.locator('a[href="/units/1770?tab=skins"]')).toHaveCount(1);

  await page.getByRole("searchbox").fill("ナナリー");
  await expect(cards).toHaveCount(1);

  await nanaly.locator(".aigis-skin-art").click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a unit with a skin shows the Skins tab; one without hides it", async ({ page }) => {
  await page.goto("/units/29");
  await page.getByRole("tab", { name: /Skins/ }).click();
  await expect(page).toHaveURL(/[?&]tab=skins/);
  await expect(page.locator(".aigis-skin-card")).toHaveCount(1);
  await expect(page.locator("#skin-1")).toContainText("白きレースガール ナナリー");
  await expect(page.locator("#skin-1 .aigis-skin-icon").first()).toHaveJSProperty("complete", true);

  await page.goto("/units/10");
  await expect(page.getByRole("tab", { name: "Stats" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Skins/ })).toHaveCount(0);
});
