import { expect, test, type Page } from "@playwright/test";

// Every page, in every state the checks below reach, has to fit a phone screen. The body clips
// horizontal overflow, so content that is too wide is cut off rather than scrollable: the check
// is per element, not only the page width.

const WIDTHS = [375, 320];

/** Elements that stick out of the viewport and are not held by a scroll/clip box that fits. */
async function tooWide(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const fits = (r: DOMRect) => r.right <= W + 0.5 && r.left >= -0.5;
    const clipper = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return p;
      }
      return null;
    };
    window.scrollTo(0, window.scrollY);
    const out: string[] = [];
    if (document.documentElement.scrollWidth > W) out.push(`page is ${document.documentElement.scrollWidth - W}px too wide`);
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || fits(r) || getComputedStyle(el).visibility === "hidden") continue;
      const c = clipper(el);
      if (c && fits(c.getBoundingClientRect())) continue;
      const parent = el.parentElement;
      if (parent && parent !== document.body && !fits(parent.getBoundingClientRect())) continue;
      const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).join(".") : "";
      out.push(`${el.tagName.toLowerCase()}${cls ? "." + cls : ""} [${Math.round(r.left)}..${Math.round(r.right)}]`);
    }
    return out;
  });
}

async function expectFits(page: Page, where: string) {
  // animated tabs keep fetching frames, so the network may never go quiet
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
  await page.waitForTimeout(300);
  expect(await tooWide(page), where).toEqual([]);
}

async function openAllDetails(page: Page) {
  for (const s of await page.locator("details:not([open]) > summary").all()) {
    if (await s.isVisible()) await s.click({ timeout: 2_000 }).catch(() => undefined);
  }
}

/** Checks the page as loaded, then after each of its tabs with every <details> opened. */
async function expectFitsEveryTab(page: Page, path: string) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expectFits(page, path);
  const tabs = page.locator("[role=tab]");
  const n = await tabs.count();
  for (let i = 0; i < n; i++) {
    const name = (await tabs.nth(i).innerText()).trim();
    await tabs.nth(i).click();
    await openAllDetails(page);
    await expectFits(page, `${path} tab "${name}"`);
  }
}

const LISTS = [
  "/", "/units", "/prince", "/collection", "/enemies", "/stages", "/stages?cat=all", "/story", "/buffs",
  "/costgen", "/weather", "/dps", "/team", "/changelog", "/artists", "/skins", "/tags/%E7%A5%9E", "/no-such-page",
];
const DETAILS = ["/units/2901", "/units/1826", "/units/1", "/units/1603", "/units/29", "/stages/7770", "/stages/9999", "/enemies/11250"];

for (const width of WIDTHS) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("every list page fits", async ({ page }) => {
      test.setTimeout(240_000);
      for (const path of LISTS) {
        await page.goto(path, { waitUntil: "domcontentloaded" });
        await expectFits(page, path);
      }
    });

    for (const path of DETAILS) {
      test(`${path} fits on every tab`, async ({ page }) => {
        test.setTimeout(180_000);
        await expectFitsEveryTab(page, path);
      });
    }

    test("dps with a unit, buffers and every list open fits", async ({ page }) => {
      test.setTimeout(180_000);
      await page.goto("/dps");
      await page.getByPlaceholder("pick unit (name / id)…").fill("2901");
      await page.locator(".cg-search-drop button", { hasText: "#2901" }).first().click();
      await expect(page.locator(".dps-result")).toBeVisible();
      await expectFits(page, "dps unit");
      for (const id of [2475, 2884, 2900, 2897]) {
        await page.getByPlaceholder("add buffer (unit name / id)…").fill(String(id));
        await page.locator(".cg-search-drop button", { hasText: `#${id}` }).first().click();
        await expect(page.locator(".dps-buffer", { hasText: `#${id}` })).toBeVisible();
      }
      await page.getByText("Count this unit's own buffs on itself").click();
      await page.getByText("Show rows that cannot apply").click();
      await openAllDetails(page);
      await expectFits(page, "dps buffers");
    });

    test("cost gen with units added fits", async ({ page }) => {
      test.setTimeout(120_000);
      await page.goto("/costgen");
      for (const id of [2901, 2474, 2960]) {
        await page.getByPlaceholder("add unit (name / id)…").fill(String(id));
        await page.locator(".cg-search-drop button", { hasText: `#${id}` }).first().click();
      }
      await expect(page.locator(".cg-card")).toHaveCount(3);
      await openAllDetails(page);
      await expectFits(page, "costgen units");
    });

    test("team builder with a target and formation fits", async ({ page }) => {
      test.setTimeout(120_000);
      await page.goto("/team?t=2901&pool=all&q=1");
      const cands = page.locator(".team-cand");
      await expect(cands.first()).toBeVisible();
      await cands.first().getByRole("button", { name: "add" }).click();
      await expect(page.locator(".team-member")).toHaveCount(2);
      await openAllDetails(page);
      await expectFits(page, "team formation");
    });
  });
}
