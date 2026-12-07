import { expect, test } from "@playwright/test";

async function pickUnit(page: import("@playwright/test").Page, id: number) {
  await page.goto("/dps");
  await page.getByPlaceholder("pick unit (name / id)…").fill(String(id));
  await page.locator(".cg-search-drop button", { hasText: `#${id}` }).first().click();
  await expect(page.locator(".dps-result")).toBeVisible();
}

test("dps page computes a result for a picked unit and skill", async ({ page }) => {
  await pickUnit(page, 2901);
  await page.getByLabel("Skill").selectOption("base");
  await expect(page.locator(".dps-result tbody tr")).toHaveCount(2);
  const steps = page.locator(".dps-breakdown").nth(1);
  await expect(steps.locator("tr", { hasText: "Skill self ATK" })).toContainText("x2");
});

async function addBuffer(page: import("@playwright/test").Page, id: number) {
  await page.getByPlaceholder("add buffer (unit name / id)…").fill(String(id));
  await page.locator(".cg-search-drop button", { hasText: `#${id}` }).first().click();
  await expect(page.locator(".dps-buffer", { hasText: `#${id}` })).toBeVisible();
  return page.locator(".dps-buffer", { hasText: `#${id}` });
}

test("a buffer applies its buffs automatically and each row can be turned off", async ({ page }) => {
  await pickUnit(page, 2901); // female
  const atkCell = page.locator(".dps-result tbody tr").first().locator("td").nth(1);
  const before = await atkCell.innerText();
  const card = await addBuffer(page, 2475); // Vulcano (Bride): female / owner / prince
  await expect(atkCell).not.toHaveText(before);
  for (const box of await card.locator("tbody input[type=checkbox]").all()) await box.uncheck();
  await expect(atkCell).toHaveText(before);
});

test("buffer rows that cannot reach the unit are not applied", async ({ page }) => {
  await pickUnit(page, 308); // Dark Knight, male, not a prince
  const card = await addBuffer(page, 2475);
  await expect(card).toContainText("No buffs from this setup reach the selected unit.");
});

test("granted abilities: Murasame anti-ground and Sill's always-on modifier", async ({ page }) => {
  await pickUnit(page, 2901);
  await addBuffer(page, 2884);
  const steps = page.locator(".dps-breakdown").first();
  await expect(steps).toContainText("granted by Murasame");
  await page.getByLabel("Enemy is flying").check();
  await expect(steps).not.toContainText("granted by Murasame");
  await addBuffer(page, 2900);
  await expect(steps).toContainText("granted by Sill");
});

test("Rance's normal skill sets PAD on the buffed unit", async ({ page }) => {
  await pickUnit(page, 2901);
  const card = await addBuffer(page, 2897);
  await card.locator(".dps-buffer-head select").nth(1).selectOption("base");
  await expect(page.locator(".dps-breakdown").first()).toContainText("Set PAD");
  await expect(page.locator(".dps-breakdown").first()).toContainText("20f");
});

test("archer's flying bonus is a condition checkbox", async ({ page }) => {
  await pickUnit(page, 1099);
  await page.getByLabel("Class").selectOption({ index: 0 });
  const row = page.locator(".dps-own tr", { hasText: "Damage modifier on hit" }).first();
  await expect(row).toContainText("x1.5");
  await expect(row).toContainText("no");
  await expect(page.locator(".dps-breakdown").first()).not.toContainText("x1.5");
  await expect(page.getByLabel("Enemy has tag: 水面")).toBeVisible();
  await page.getByLabel("Enemy is flying").check();
  await expect(row).toContainText("yes");
  await expect(page.locator(".dps-breakdown").first()).toContainText("x1.5");
});

test("there is no enemy picker, only HP / DEF / MR inputs", async ({ page }) => {
  await pickUnit(page, 2901);
  await expect(page.getByPlaceholder("enemy id / race / tag…")).toHaveCount(0);
  await expect(page.getByPlaceholder("stage name / event / quest id…")).toHaveCount(0);
  await page.getByLabel("DEF", { exact: true }).fill("300");
  await expect(page.locator(".dps-breakdown").first()).toContainText("max(ATK - DEF");
});

test("lia's ally ATK placeholder reads the ally row, not her self row", async ({ page }) => {
  await page.goto("/units/2901?tab=skills");
  const row = page.locator("tr", { hasText: "女王様の鞭" }).first();
  await expect(row).toContainText("1.6");
});

test("HP-ratio conditions become sliders", async ({ page }) => {
  await pickUnit(page, 1539); // ability 1 tiers on GetEnemyHPRatio() <= 30/50/70/90
  const slider = page.locator(".cg-slider", { hasText: "Enemy HP %" }).locator("input[type=range]");
  await expect(slider).toBeVisible();
  await slider.fill("20");
  await expect(page.locator(".dps-breakdown").first()).toContainText("x2");
});

test("PAD reductions do not stack: only the strongest applies", async ({ page }) => {
  await pickUnit(page, 2901);
  await addBuffer(page, 2294); // Finesse (Black), bard -35%
  await addBuffer(page, 336); // Towa, -20% (ability 91, all allies)
  const steps = page.locator(".dps-breakdown").first();
  await expect(steps).toContainText("PAD -35%");
  await expect(steps).toContainText("reductions do not stack");
});

test("a buffer's skill-stage boost follows the chosen stage (Tristella bard ATK)", async ({ page }) => {
  await pickUnit(page, 2901);
  const card = await addBuffer(page, 2629); // Black Tristella, AW skill stages x1.2/x1.6/x2.0 on +50%
  const steps = page.locator(".dps-breakdown").first();
  await expect(steps).toContainText("x1.6");
  await card.locator(".dps-buffer-head select").nth(2).selectOption({ index: 2 });
  await expect(steps).toContainText("x2");
  await card.getByText("Skill active").click();
  await expect(steps).toContainText("x1.5");
});

test("Tilt's ATK per death is a death-count slider", async ({ page }) => {
  await pickUnit(page, 1705);
  const row = page.locator(".dps-own tr", { hasText: "ATK per death" }).first();
  await expect(row).toContainText("counts this unit's own deaths");
  const slider = row.locator("input[type=range]");
  await expect(slider).toHaveAttribute("max", "2");
  const atk = page.locator(".dps-result tbody tr").first().locator("td").nth(1);
  const before = await atk.innerText();
  await slider.fill("2");
  await expect(atk).not.toHaveText(before);
});

test("Silky's padded AW skill counts only the damaging hits", async ({ page }) => {
  await pickUnit(page, 2902);
  await page.getByLabel("Skill").first().selectOption("awakened");
  const steps = page.locator(".dps-breakdown").nth(1);
  await expect(steps.locator("tr", { hasText: "Hits per attack" }).locator("td").nth(1)).toHaveText("9");
  await expect(steps).toContainText("15 shots, 9 deal damage");
  await expect(page.locator(".dps-tile").nth(1)).toContainText("on 5");
});

test("Belladonna's AW skill is 2 damaging hits (4 shots, 2 empty, trailing blank ignored)", async ({ page }) => {
  await pickUnit(page, 2598);
  await page.getByLabel("Skill").first().selectOption("awakened");
  const steps = page.locator(".dps-breakdown").nth(1);
  await expect(steps.locator("tr", { hasText: "Hits per attack" }).locator("td").nth(1)).toHaveText("2");
  await expect(steps).toContainText("4 shots, 2 deal damage");
});

test("Tellur: class 3-shot attack counts 3 hits; AW skill sets her own PAD", async ({ page }) => {
  await pickUnit(page, 2961);
  await page.getByLabel("Skill").first().selectOption("base");
  const noSkill = page.locator(".dps-breakdown").first();
  const base = page.locator(".dps-breakdown").nth(1);
  await expect(noSkill.locator("tr", { hasText: "Hits per attack" }).locator("td").nth(1)).toHaveText("3");
  await expect(base.locator("tr", { hasText: "Hits per attack" }).locator("td").nth(1)).toHaveText("3");
  await page.getByLabel("Skill").first().selectOption("awakened");
  const aw = page.locator(".dps-breakdown").nth(1);
  await expect(aw.locator("tr", { hasText: "Hits per attack" }).locator("td").nth(1)).toHaveText("6");
  await expect(aw.locator("tr", { hasText: "Set PAD" })).toContainText("1f");
  await expect(aw.locator("tr", { hasText: "Attack interval" })).toContainText("39f");
});

test("Tellur's 3rd shot is true damage: each shot uses its own damage type", async ({ page }) => {
  await pickUnit(page, 2961);
  await page.getByLabel("MR %").fill("50");
  const steps = page.locator(".dps-breakdown").first();
  await expect(steps).toContainText("Magic hit");
  await expect(steps).toContainText("True-damage hit");
  await expect(steps.locator("tr", { hasText: "Average per hit" })).toContainText("魔法, 魔法, 貫通");
});

test("possession buffs: Maize (Black) ATK +3% applies only when ticked", async ({ page }) => {
  await pickUnit(page, 2901);
  const atk = page.locator(".dps-result tbody tr").first().locator("td").nth(1);
  const before = await atk.innerText();
  const box = page.locator(".aigis-dps-extra").first();
  await box.locator("summary").click();
  await box.getByLabel("Maize (Black)").check();
  await expect(atk).not.toHaveText(before);
  await expect(page.locator(".dps-breakdown").first()).toContainText("Maize (Black) (possession)");
});

test("War God Blessing: Aeromaster Archer on-hit bonus needs a flying enemy", async ({ page }) => {
  await pickUnit(page, 1099); // Pommier, Archer
  await page.locator(".dps-model summary").click();
  await page.getByLabel("Damage modifiers").selectOption("multiply");
  const box = page.locator(".aigis-dps-extra").nth(1);
  await box.locator("summary").click();
  const row = box.locator("tr", { hasText: "エアロマスターアーチャー" });
  await row.locator("input[type=checkbox]").check();
  const steps = page.locator(".dps-breakdown").first();
  await expect(steps).not.toContainText("エアロマスターアーチャー");
  await page.getByLabel("Enemy is flying").check();
  await expect(row).toContainText("applies");
  await expect(steps).toContainText("エアロマスターアーチャー (War God Blessing): x1.1 on hit");
});

test("War God Blessings list only the ones whose unit filter matches (no_change_condition)", async ({ page }) => {
  await pickUnit(page, 2901); // human
  const box = page.locator(".aigis-dps-extra").nth(1);
  await box.locator("summary").click();
  await expect(box.locator("tr", { hasText: "『人間』攻撃力強化" }).first()).toBeVisible();
  await expect(box.locator("tr", { hasText: "『魔界』攻撃力強化" })).toHaveCount(0);
  await pickUnit(page, 2961); // demon
  const box2 = page.locator(".aigis-dps-extra").nth(1);
  await box2.locator("summary").click();
  await expect(box2.locator("tr", { hasText: "『人間』攻撃力強化" })).toHaveCount(0);
});

test("possession buffs start ticked for units owned on the Collection page", async ({ page }) => {
  await page.goto("/dps"); // a first visit records the What's new popup as seen
  await page.evaluate(() => {
    localStorage.setItem("aigis-ui-store", JSON.stringify({ state: { collectionOwned: [2688] }, version: 1 }));
  });
  await pickUnit(page, 2901);
  const box = page.locator(".aigis-dps-extra").first();
  await expect(box).toHaveAttribute("open", "");
  await expect(box.getByLabel("Maize (Black)")).toBeChecked();
  await expect(page.locator(".dps-breakdown").first()).toContainText("Maize (Black) (possession)");
  await box.getByLabel("Maize (Black)").uncheck();
  await expect(page.locator(".dps-breakdown").first()).not.toContainText("Maize (Black) (possession)");
});

test("possession: Black and Platinum share a stack key, the higher one applies", async ({ page }) => {
  await pickUnit(page, 2853); // Mecha Idol Arge★Alta (machine)
  const box = page.locator(".aigis-dps-extra").first();
  await box.locator("summary").click();
  await box.getByLabel("Arge (Platinum)").check();
  const steps = page.locator(".dps-breakdown").first();
  await expect(steps).toContainText("Arge (Platinum) (possession)");
  await box.getByLabel("Arge (Black)").check();
  await expect(steps).toContainText("Arge (Black) (possession)");
  await expect(steps).not.toContainText("Arge (Platinum) (possession)");
  await expect(box.locator("tr", { hasText: "Arge (Platinum)" })).toContainText("overridden by Arge (Black)");
});

test("unit names on the page link to their unit pages", async ({ page }) => {
  await pickUnit(page, 2961);
  await expect(page.locator(".cg-card-head a", { hasText: "Tellur" })).toHaveAttribute("href", "/units/2961");
  await addBuffer(page, 2475);
  await expect(page.locator(".dps-buffer-head a[href='/units/2475']")).toBeVisible();
  const box = page.locator(".aigis-dps-extra").first();
  await box.locator("summary").click();
  await expect(box.locator("a[href='/units/2688']")).toBeVisible();
});

test("class-gated blessings (some deployed unit matches) reach only that class", async ({ page }) => {
  await pickUnit(page, 1099); // Pommier, Archer
  const box = page.locator(".aigis-dps-extra").nth(1);
  await box.locator("summary").click();
  await expect(box.locator("tr", { hasText: "吸血鬼狩人の夜" })).toHaveCount(0);
  await expect(box.locator("tr", { hasText: "セーラーズハイウェイブ" })).toHaveCount(0);
  await pickUnit(page, 1603); // Cruz, Vampire Hunter
  const box2 = page.locator(".aigis-dps-extra").nth(1);
  await box2.locator("summary").click();
  await expect(box2.locator("tr", { hasText: "吸血鬼狩人の夜" })).toHaveCount(1);
});

test("unticking the last box keeps the list open", async ({ page }) => {
  await pickUnit(page, 2901);
  const box = page.locator(".aigis-dps-extra").first();
  await box.locator("summary").click();
  await box.getByLabel("Maize (Black)").check();
  await box.getByLabel("Maize (Black)").uncheck();
  await expect(box).toHaveAttribute("open", "");
  await expect(box.getByLabel("Maize (Black)")).toBeVisible();
});

test("share link restores the whole setup", async ({ page, context }) => {
  await pickUnit(page, 2902);
  await page.getByLabel("Skill").first().selectOption("awakened");
  await page.getByLabel("DEF", { exact: true }).fill("500");
  const card = await addBuffer(page, 2629);
  await card.locator(".dps-buffer-head select").nth(2).selectOption({ index: 2 });
  const dps = await page.locator(".dps-tile-value").nth(1).innerText();
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  const url = page.url();
  expect(url).toContain("/dps?z=");
  expect(url.length).toBeLessThan(200);

  const fresh = await context.newPage();
  await fresh.goto(url);
  await expect(fresh.locator(".dps-tile-value").nth(1)).toHaveText(dps);
  await expect(fresh.getByLabel("DEF", { exact: true })).toHaveValue("500");
  await expect(fresh.locator(".dps-buffer", { hasText: "#2629" })).toBeVisible();
  await expect(fresh.locator(".dps-breakdown").nth(1)).toContainText("Failnaught");
});

test("Ovie's HP-tier conditional ATK rows replace each other", async ({ page }) => {
  await pickUnit(page, 2722);
  const slider = page.locator(".cg-slider", { hasText: "Own HP %" }).locator("input[type=range]");
  await slider.fill("40");
  const steps = page.locator(".dps-breakdown").first();
  const rows = steps.locator("tr", { hasText: "Ability 83" });
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("50");
});

test("old ?s= share links still open", async ({ page }) => {
  const st = { u: 2902, c: 1, l: "max", sl: "awakened", st: 0, a: true, e: [0, 500, 0] };
  const code = Buffer.from(JSON.stringify(st)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await page.goto(`/dps?s=${code}`);
  await expect(page.locator(".dps-card-head, .cg-card-head").first()).toContainText("#2902");
  await expect(page.getByLabel("DEF", { exact: true })).toHaveValue("500");
  await expect(page.locator(".dps-result tbody tr")).toHaveCount(2);
});

test("switched-off buffer rows are shared by content key, not row position", async ({ page, context }) => {
  await pickUnit(page, 2901);
  const card = await addBuffer(page, 2475);
  const atk = page.locator(".dps-result tbody tr").first().locator("td").nth(1);
  const box = card.locator("tbody input[type=checkbox]").first();
  await box.uncheck();
  const after = await atk.innerText();
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  const url = page.url();
  // the encoded off entry is a hash string, never a bare row number
  const z = new URL(url).searchParams.get("z")!;
  const zlib = await import("node:zlib");
  const json = JSON.parse(zlib.inflateRawSync(Buffer.from(z.replace(/-/g, "+").replace(/_/g, "/"), "base64")).toString());
  const offs = json[14][0].slice(5);
  expect(offs.length).toBe(1);
  expect(typeof offs[0]).toBe("string");
  expect(offs[0]).not.toMatch(/^row\d+$/);

  const fresh = await context.newPage();
  await fresh.goto(url);
  await expect(fresh.locator(".dps-result tbody tr").first().locator("td").nth(1)).toHaveText(after);
  await expect(fresh.locator(".dps-buffer", { hasText: "#2475" }).locator("tbody input[type=checkbox]").first()).not.toBeChecked();
});
