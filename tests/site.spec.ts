import fs from "node:fs";
import { expect, test } from "@playwright/test";

test("home shows current events and new units", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".hub-bar__home")).toHaveText("Aigis Database");
  await expect(page.getByRole("heading", { name: "Current events" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "New units" })).toBeVisible();
  const tile = page.locator(".home-unit-tile").first();
  await expect(tile).toBeVisible();
  await tile.click();
  await expect(page).toHaveURL(/\/units\/\d+$/);
});

test("a home event card opens that event", async ({ page }) => {
  const missions: { mission_id: number; timing: string }[] = JSON.parse(
    fs.readFileSync("public/data/current_missions.json", "utf-8"));
  test.skip(!missions.some((m) => m.timing === "running"), "no event running");
  await page.goto("/");
  const card = page.locator(".home-event-card").first();
  const href = await card.getAttribute("href");
  const mid = /[?&]m=(\d+)/.exec(href ?? "")?.[1];
  expect(mid).toBeTruthy();
  await card.click();
  await expect(page).toHaveURL(new RegExp(`/stages\\?cat=running&m=${mid}$`));
  await expect(page.locator(".stage-card-name a").first()).toBeVisible();
});

test("home lists every running rate-up with its units", async ({ page }) => {
  const summons: { key: string; banner_id: number; open: string; close: string; units: number[] }[] = JSON.parse(
    fs.readFileSync("public/data/current_summons.json", "utf-8"));
  const jst = (t: string) => Date.parse(`${t.replace(/\//g, "-").replace(" ", "T")}+09:00`);
  const live = summons.filter((s) => s.units.length && jst(s.open) <= Date.now() && (!s.close || Date.now() <= jst(s.close)));
  test.skip(!live.length, "no rate-up running");
  // banners are gitignored (served from the assets CDN), so a CI checkout has none
  const withArt = live.filter((s) =>
    fs.existsSync(`public/banners/summon_${s.banner_id ? `b${s.banner_id}` : s.key}.png`));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Current rate-up" })).toBeVisible();
  await expect(page.locator(".home-summon")).toHaveCount(live.length);
  // banners load lazily, and a missing one is only dropped once it has tried to load
  for (const card of await page.locator(".home-summon").all()) await card.scrollIntoViewIfNeeded();
  await expect(page.locator(".home-summon img.home-summon-banner")).toHaveCount(withArt.length);
  // a unit can be on more than one running banner
  for (const id of new Set(live.flatMap((s) => s.units))) {
    await expect(page.locator(`.home-summon a[href="/units/${id}"]`).first()).toBeVisible();
  }
});

test("unit list puts the newest release first, not the highest id", async ({ page }) => {
  const units: { id: number; npc?: boolean; prince?: boolean; implementation_date?: string | null }[] =
    await (await page.request.get("/data/units.json")).json();
  await page.goto("/units");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile").first()).toBeVisible();
  const ids = await page.locator(".hub-unit-grid a.hub-unit-tile").evaluateAll((els) =>
    els.slice(0, 20).map((e) => Number(/\/units\/(\d+)/.exec(e.getAttribute("href") ?? "")?.[1])));
  const date = new Map(units.map((u) => [u.id, u.implementation_date || ""]));
  const dates = ids.map((id) => date.get(id)!);
  expect(dates).toEqual([...dates].sort().reverse());
  // within one release day, highest id first
  for (let i = 1; i < ids.length; i++) if (dates[i] === dates[i - 1]) expect(ids[i]).toBeLessThan(ids[i - 1]);
  // every listed unit released after the 20th tile's day is in those 20, low ids included
  // (prince cards are listed on /prince, not here)
  const cutoff = dates[dates.length - 1];
  for (const u of units) {
    if (!u.npc && !u.prince && (u.implementation_date || "") > cutoff) expect(ids).toContain(u.id);
  }
});

// Each page's data rendering has its own spec; this one only checks the header links route,
// so it does not wait on the large list downloads (enemies.json is ~7 MB).
test("header navigation reaches every page", async ({ page }) => {
  await page.goto("/");
  const nav = [
    ["Units", "/units"], ["Prince", "/prince"], ["Skins", "/skins"], ["Collection", "/collection"], ["Enemies", "/enemies"], ["Stages", "/stages"],
    ["Story", "/story"], ["Buffs", "/buffs"], ["Cost Gen", "/costgen"], ["DPS", "/dps"], ["Weather", "/weather"],
  ] as const;
  for (const [name, path] of nav) {
    // the sidebar holds the section links; the home page repeats them as chips and cards
    const link = page.locator(".hub-sidebar").getByRole("link", { name, exact: true });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.locator("main")).toHaveText(/\S/);
  }
});

test("old hash links move to the same path", async ({ page }) => {
  await page.goto("/#/units/101?tab=quotes");
  await expect(page).toHaveURL(/\/units\/101\?tab=quotes$/);
  await expect(page.locator(".hub-page-header__id")).toHaveText("#101");
});

test("pages set their own title and canonical", async ({ page }) => {
  await page.goto("/units/101");
  await expect(page).toHaveTitle("Shizuka – Platinum Samurai · Aigis Database");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://aigis.altterisk.cc/units/101");

  await page.getByRole("link", { name: "Stages", exact: true }).click();
  await expect(page).toHaveTitle("Stages · Aigis Database");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://aigis.altterisk.cc/stages");
});

test("unknown paths show not found and are noindex", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByText("Page not found")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});

test("changelog page lists releases with unit links", async ({ page }) => {
  await page.goto("/changelog");
  await expect(page.getByRole("heading", { name: "What's new" })).toBeVisible();
  const first = page.locator(".hub-release").first();
  await expect(first).toBeVisible();
  await expect(page.locator(".hub-release", { hasText: "2026-10-22" }).getByRole("link", { name: "Diana (Shadow)" })).toBeVisible();
});

test("what's new popup shows once for a returning visitor and never for a first visit", async ({ page }) => {
  await page.goto("/units");
  await expect(page.locator(".hub-modal")).toHaveCount(0);

  await page.evaluate(() => localStorage.setItem("aigis.seen", JSON.stringify({ seen: { "changelog:2000-01-01": true } })));
  await page.reload();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("What's new");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("what's new popup shows for a visitor with site settings but no seen record", async ({ page }) => {
  await page.goto("/units");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("aigis-ui-store", JSON.stringify({ state: {}, version: 1 }));
  });
  await page.reload();
  await expect(page.getByRole("dialog")).toContainText("What's new");
});

test("quick search turns a keyword query into a unit list search", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").or(page.getByRole("searchbox")).first().fill("buff:atk year:2026");
  // the matching units are listed in the popup, after an entry for the whole list
  const first = page.getByRole("option").first();
  await expect(first).toContainText(/All \d+ units:/, { timeout: 30_000 });
  await expect(first).toContainText("released");
  await expect(page.getByRole("option").filter({ hasText: "Safrea" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/units\?q=buff%3Aatk(\+|%20)year%3A2026$/);
  await expect(page.locator(".hub-unit-grid .hub-unit-tile").first()).toBeVisible();
});

test("quick search finds an event by name and opens it on the stage page", async ({ page }) => {
  await page.goto("/units");
  await expect(page.locator(".hub-unit-grid .hub-unit-tile").first()).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").or(page.getByRole("searchbox")).first().fill("Beelzebub");
  const first = page.getByRole("option").first();
  // the index loads units, stages and events on first open
  await expect(first).toContainText("Majin Beelzebub's Advent", { timeout: 30_000 });
  await expect(first).toContainText("Event");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/stages\?m=500589$/);
  await expect(page.locator(".stage-card-name").first()).toBeVisible();
});
