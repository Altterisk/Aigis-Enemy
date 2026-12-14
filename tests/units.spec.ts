import { expect, test, type Page } from "@playwright/test";

// The list shows icon + name only; rarity, class and tags are in the hover card.
async function hoverCard(page: Page, i = 0) {
  const card = page.locator(".hub-preview");
  // retried: a filter re-render can swap the tile out from under the pointer, and a tile that
  // appears under a still pointer gets no hover event, so each try starts from outside the grid
  await expect(async () => {
    await page.mouse.move(0, 0);
    await page.locator(".hub-unit-grid .hub-unit-tile").nth(i).hover();
    await expect(card.locator(".hub-preview__facts")).toBeVisible({ timeout: 2000 });
  }).toPass();
  return card;
}

test("unit list renders tiles with English names", async ({ page }) => {
  await page.goto("/units");
  const tiles = page.locator(".hub-unit-grid .hub-unit-tile");
  await expect(tiles.first()).toBeVisible();
  expect(await tiles.count()).toBeGreaterThan(10);
});

test("search filters the list and reaches the unit page", async ({ page }) => {
  await page.goto("/units");
  await page.getByPlaceholder(/^Search: name/).fill("Bernard");
  const tile = page.locator(".hub-unit-grid .hub-unit-tile", { hasText: "Bernard" }).first();
  await expect(tile).toBeVisible();
  await tile.click();
  await expect(page).toHaveURL(/\/units\/\d+$/);
  await expect(page.locator(".unit-stat-table")).toBeVisible();
  await expect(page.getByText("Bernard").first()).toBeVisible();
});

test("query syntax combines effects, release year, negation and text search", async ({ page }) => {
  const count = async () => Number((await page.locator(".unit-toolbar").innerText()).match(/([\d,]+) units/)![1].replace(/,/g, ""));
  const tiles = page.locator(".hub-unit-grid .hub-unit-tile");
  // a unit that buffs ATK and cuts deploy cost, released in 2026
  await page.goto("/units?q=" + encodeURIComponent("buff:atk buff:cost year:2026"));
  await expect(tiles.filter({ hasText: "Safrea" })).toHaveCount(1);
  const both = await count();
  await page.goto("/units?q=" + encodeURIComponent("buff:atk year:2026"));
  await expect(tiles.first()).toBeVisible();
  expect(await count()).toBeGreaterThan(both);
  // brackets + or, and "-" excludes
  await page.goto("/units?q=" + encodeURIComponent("(c:dancer or c:bard) year:2025"));
  await expect(tiles.first()).toBeVisible();
  await page.goto("/units?q=" + encodeURIComponent("t:dragon -t:dragon"));
  await expect(page.getByText("No units match these filters.")).toBeVisible();
  // skill / ability text, English or Japanese
  await page.goto("/units?q=" + encodeURIComponent('o:"Soul Step"'));
  await expect(tiles.filter({ hasText: "Marnie" }).first()).toBeVisible();
  // the query as it was read
  await page.goto("/units?q=" + encodeURIComponent("r:black year>=2026"));
  await expect(page.locator(".hub-query-status")).toContainText("rarity black and released");
  // an unknown keyword is reported and ignored, not hiding everything
  await page.goto("/units?q=" + encodeURIComponent("foo:bar t:dragon"));
  await expect(page.locator(".hub-query-status__error")).toContainText("foo");
  await expect(tiles.first()).toBeVisible();
});

test("unit detail loads directly by id", async ({ page }) => {
  await page.goto("/units/10");
  await expect(page.locator(".unit-stat-table")).toBeVisible();
  await expect(page.getByText("Bernard").first()).toBeVisible();
});

test("rarity URL filter narrows the list to Black units", async ({ page }) => {
  await page.goto("/units?rarity=Black");
  const tiles = page.locator(".hub-unit-grid .hub-unit-tile");
  await expect(tiles.first()).toBeVisible();
  for (let i = 0; i < Math.min(5, await tiles.count()); i += 1) {
    const name = await tiles.nth(i).locator(".hub-unit-tile__title").innerText();
    const card = await hoverCard(page, i);
    await expect(card.locator(".hub-preview__title")).toHaveText(name);
    await expect(card.locator(".hub-preview__facts")).toContainText("Black");
  }
});

test("class filter narrows the list via the class chip search", async ({ page }) => {
  await page.goto("/units");
  const toggle = page.locator(".hub-filter-panel__toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await page.getByPlaceholder("Search classes").fill("Soldier");
  const option = page.locator(".hub-chip-search .hub-chip", { hasText: /^Soldier/ }).first();
  await expect(option).toBeVisible();
  await option.click();
  await expect(page).toHaveURL(/[?&]cls=/);
  await expect(page.locator(".hub-unit-grid .hub-unit-tile").first()).toBeVisible();
  await expect((await hoverCard(page)).locator(".hub-preview__facts")).toContainText("Soldier");
});

test("pager switches to the next page of tiles", async ({ page }) => {
  await page.goto("/units");
  const firstName = await page.locator(".hub-unit-tile__title").first().innerText();
  await page.locator(".hub-pager button", { hasText: "Next" }).first().click();
  await expect(page.locator(".hub-unit-tile__title").first()).not.toHaveText(firstName);
  await expect(page.locator(".hub-pager").first()).toContainText("Page 2");
  await expect(page).toHaveURL(/[?&]page=1(&|$)/);
});

test("old 0-based ?page= links open the same page", async ({ page }) => {
  await page.goto("/units?page=2&rarity=Black");
  await expect(page.locator(".hub-pager").first()).toContainText("Page 3");
  await expect((await hoverCard(page)).locator(".hub-preview__facts")).toContainText("Black");
});

test("back/forward restores unit filters", async ({ page }) => {
  await page.goto("/units?rarity=Black&q=a");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile").first()).toBeVisible();
  await page.locator(".hub-unit-grid .hub-unit-tile").first().click();
  await expect(page).toHaveURL(/\/units\/\d+$/);
  await page.goBack();
  await expect(page).toHaveURL(/rarity=Black/);
  await expect(page.getByPlaceholder(/^Search: name/)).toHaveValue("a");
});

test("filter panel toggles and the list fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/units");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile").first()).toBeVisible();
  const toggle = page.locator(".hub-filter-panel__toggle");
  const wasOpen = (await toggle.getAttribute("aria-expanded")) === "true";
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", String(!wasOpen));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("unit hover cards show faction and race tags in English", async ({ page }) => {
  await page.goto("/units?q=2913");
  const tags = (await hoverCard(page)).locator(".hub-preview__badges");
  await expect(tags).toContainText("White Empire");
  await expect(tags).not.toContainText("白の帝国");
});

test("gender codes 100 and 4 show as Support and Genderless", async ({ page }) => {
  await page.goto("/units?q=2913");
  const support = (await hoverCard(page)).locator(".hub-preview__badges");
  await expect(support).toContainText("Support");
  await expect(support).not.toContainText("100");
  await page.goto("/units?q=Platinum%20Armor&npc=1");
  await expect((await hoverCard(page)).locator(".hub-preview__badges")).toContainText("Genderless");
});

test("avatar units (ability 353) form their own Anywhere position", async ({ page }) => {
  await page.goto("/units?position=anywhere");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(2);
  await page.goto("/units/2940");
  await expect(page.locator("main")).toContainText("Anywhere (designated tile)");
  await page.goto("/units/2939");
  await expect(page.locator("main")).not.toContainText("Anywhere (designated tile)");
});

test("trait filters: hero, support, crossover, third scene and trading post", async ({ page }) => {
  await page.goto("/units?trait=hero&q=2940");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(1);
  await page.goto("/units?trait=support&q=2913");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(1);
  await page.goto("/units?trait=crossover&q=2913");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(0);
  await page.goto("/units?trait=crossover&q=2700");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(1);
  await page.goto("/units?trait=crossover,support&q=2913");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(0);
  await page.goto("/units?trait=third_scene&q=32");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile", { hasText: "Camilla" }).first()).toBeVisible();
  await page.goto("/units?trait=third_scene&q=2940");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(0);
  await page.goto("/units?trait=trading_post&q=Nina");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile", { hasText: "Nina" }).first()).toBeVisible();
  await page.goto("/units?trait=trading_post&q=Izelf");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile", { hasText: "Izelf" }).first()).toBeVisible();
  await page.goto("/units?trait=trading_post&q=Saki");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile", { hasText: "Saki" }).first()).toBeVisible();
  await page.goto("/units?trait=trading_post&q=2913");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile")).toHaveCount(0);
});

test("acquisition: list filter and unit page summary", async ({ page }) => {
  const tiles = page.locator(".hub-unit-grid .hub-unit-tile");
  await page.goto("/units?acq=gacha_paid&q=2724");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units?acq=event&q=2724");
  await expect(tiles).toHaveCount(0);
  await page.goto("/units?acq=event&q=2958");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units/2724");
  await expect(page.locator(".unit-infobox").getByRole("link", { name: "Gacha / Paid" })).toHaveAttribute("href", "/units?acq=gacha_paid");
  await page.goto("/units/2958");
  await page.locator(".unit-infobox").getByRole("link", { name: "Event", exact: true }).click();
  await expect(page).toHaveURL(/\/units\?acq=event$/);
  const toggle = page.locator(".hub-filter-panel__toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(page.getByText("Acquisition", { exact: true })).toBeVisible();
});

test("summon pool filter: standard, empire, hero, collab and paid", async ({ page }) => {
  const tiles = page.locator(".hub-unit-grid .hub-unit-tile");
  await page.goto("/units?summon=standard&q=2932");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units?summon=empire&q=2932");
  await expect(tiles).toHaveCount(0);
  await page.goto("/units?summon=empire&q=2915");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units?summon=hero&q=903");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units?summon=hero&q=2891");
  await expect(tiles).toHaveCount(0);
  await page.goto("/units?summon=paid&q=2891");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units?summon=collab,standard&q=2700");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units?summon=standard");
  const toggle = page.locator(".hub-filter-panel__toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(page.getByText("Summon pool", { exact: true })).toBeVisible();
});

test("anniversary selection ticket filter picks the ticket's year", async ({ page }) => {
  const tiles = page.locator(".hub-unit-grid .hub-unit-tile");
  await page.goto("/units?anniv=13&q=2932");
  await expect(tiles).toHaveCount(0);
  await page.goto("/units?anniv=13&q=2724");
  await expect(tiles).toHaveCount(1);
  await page.goto("/units?anniv=12.5&q=2724");
  await expect(tiles).toHaveCount(0);
  await page.goto("/units?anniv=4&q=Minerva");
  await expect(tiles.first()).toBeVisible();
  const toggle = page.locator(".hub-filter-panel__toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(page.getByText("13th", { exact: true })).toBeVisible();
});
