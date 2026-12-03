// Quick search entries and link hover cards for the hub shell (SiteShell search, EntityPreview).
import { PreviewCard, compileQuery, querySuggest, type SearchEntry } from "@altterisk/game-hub";
import { BUFF_FIELDS, TEXT_FIELDS, unitQuerySpec } from "./unitQuery";
import { loadJSONFile as loadJSON, spriteUrl, tagName, unitImageUrl, type EventInfoEntry } from "./data";
import { RACE_LABELS, TAG_LABELS } from "./tagLabels";
import { altName, gameName, getLang, rarityName } from "./i18n";
import type { BuffRow, GlobalEnemy, Localisation, StageIndexEntry, UnitIndexEntry } from "./types";

const units = () => loadJSON<UnitIndexEntry[]>("units");
const enemies = () => loadJSON<GlobalEnemy[]>("enemies");
const T = (en: string, ja: string) => (getLang() === "ja" ? ja : en);

/** Every unit and event by name, in both languages, plus the site's own pages. */
export async function searchEntries(pages: [string, string][]): Promise<SearchEntry[]> {
  const [us, ss, info] = await Promise.all([
    units(), loadJSON<StageIndexEntry[]>("stages_index"),
    loadJSON<Record<string, EventInfoEntry>>("event_info").catch(() => ({} as Record<string, EventInfoEntry>)),
  ]);
  const out: SearchEntry[] = pages.map(([href, name]) => ({ name, href, kind: T("Page", "ページ") }));
  for (const u of us) {
    if (u.npc) continue;
    const name = gameName(u.name_en, u.name) || `#${u.id}`;
    out.push({
      name, alt: [altName(u.name_en, u.name), u.name ?? "", String(u.id)].filter(Boolean),
      kind: T("Unit", "ユニット"), href: `/units/${u.id}`, icon: unitImageUrl("icon", u.id),
    });
  }
  // one entry per event (mission), which opens it on the stage page
  const eventName = (s: StageIndexEntry) => gameName(s.mission_id ? info[String(s.mission_id)]?.en : null, s.event);
  const seen = new Set<number>();
  for (const s of ss) {
    if (!s.mission_id || seen.has(s.mission_id) || !s.event) continue;
    seen.add(s.mission_id);
    const en = info[String(s.mission_id)]?.en;
    out.push({
      name: eventName(s), alt: [altName(en, s.event), en ?? "", s.event].filter(Boolean),
      kind: T("Event", "イベント"), href: `/stages?m=${s.mission_id}`,
    });
  }
  return out;
}

// data a unit query may need, each loaded once
let buffIndex: Promise<Map<number, BuffRow[]>> | null = null;
const loadBuffs = () => (buffIndex ??= loadJSON<BuffRow[]>("buff_index").then((rows) => {
  const m = new Map<number, BuffRow[]>();
  rows.forEach((r) => { const l = m.get(r.u); if (l) l.push(r); else m.set(r.u, [r]); });
  return m;
}).catch(() => new Map()));
let searchText: Promise<Record<string, string>> | null = null;
const loadText = () => (searchText ??= loadJSON<Record<string, string>>("search_text").catch(() => ({})));
let bondIds: Promise<Set<number>> | null = null;
const loadBond = () => (bondIds ??= loadJSON<number[]>("bond_quest_ids").then((l) => new Set(l)).catch(() => new Set<number>()));
const loadLoc = () => loadJSON<Localisation>("localisation")
  .then((l) => ({ ...l, races: { ...l.races, ...RACE_LABELS }, tags: { ...l.tags, ...TAG_LABELS } }))
  .catch(() => null);

const SUGGEST_UNITS = 30;

type QueryData = { loc: Localisation | null; buffs: Map<number, BuffRow[]> | null; text: Record<string, string> | null; bondQuest: Set<number> | null };

/**
 * A typed unit query (one with keywords): the units it matches, newest first, as quick-search
 * results, after one entry that opens the whole list on the unit page.
 */
export function unitQuerySuggest(text: string): Promise<SearchEntry[]> {
  return querySuggest<UnitIndexEntry, QueryData>(text, {
    items: units,
    compile: (q, all, d) => compileQuery(q, unitQuerySpec(all, d ?? { loc: null, buffs: null, text: null, bondQuest: null })),
    load: async (probe) => {
      const has = (keys: string[]) => keys.some((k) => probe.fields.has(k));
      const [loc, buffs, txt, bond] = await Promise.all([
        loadLoc(),
        has(BUFF_FIELDS) ? loadBuffs() : null,
        has(TEXT_FIELDS) ? loadText() : null,
        /is[:=]\s*(bond|third)/i.test(text) ? loadBond() : null,
      ]);
      return { loc, buffs, text: txt, bondQuest: bond };
    },
    include: (u) => !u.npc && !u.prince,
    sort: (a, b) => (b.implementation_date || "").localeCompare(a.implementation_date || "") || b.id - a.id,
    limit: SUGGEST_UNITS,
    list: (n, label) => ({
      name: `${T(n === 1 ? "1 unit:" : "All {n} units:", "全{n}ユニット:").replace("{n}", n.toLocaleString())} ${label}`,
      kind: T("Unit list", "一覧"),
      href: `/units?q=${encodeURIComponent(text)}`,
    }),
    entry: (u) => ({
      name: gameName(u.name_en, u.name) || `#${u.id}`,
      alt: [altName(u.name_en, u.name)].filter(Boolean),
      kind: T("Unit", "ユニット"),
      href: `/units/${u.id}`,
      icon: unitImageUrl("icon", u.id),
    }),
  });
}

type Preview = { kind: "unit"; u: UnitIndexEntry; cls: string; tags: string[] } | { kind: "enemy"; e: GlobalEnemy };

/** /units/12 and /enemies/34 get a card; everything else none. */
export function previewKey(url: URL): string | null {
  const m = url.pathname.match(/^\/(units|enemies)\/(\d+)\/?$/);
  return m ? `${m[1]}:${m[2]}` : null;
}

export async function loadPreview(key: string): Promise<Preview | null> {
  const [kind, raw] = key.split(":");
  const id = Number(raw);
  if (kind === "units") {
    const u = (await units()).find((x) => x.id === id);
    if (!u) return null;
    let loc: Localisation | null = null;
    if (getLang() === "en") {
      const l = await loadJSON<Localisation>("localisation").catch(() => null);
      loc = l && { ...l, races: { ...l.races, ...RACE_LABELS }, tags: { ...l.tags, ...TAG_LABELS } };
    }
    const cls = (u.class && loc?.classes[u.class]) || u.class || "";
    return { kind: "unit", u, cls, tags: (u.tags ?? []).map((t) => tagName(loc, t)) };
  }
  const e = (await enemies()).find((x) => x.id === id);
  return e ? { kind: "enemy", e } : null;
}

const POSITION: Record<string, [string, string]> = {
  melee: ["Melee", "近接"], ranged: ["Ranged", "遠距離"], omni: ["Omni", "両用"], anywhere: ["Anywhere", "指定地点"],
};

export function renderPreview(p: Preview) {
  if (p.kind === "unit") {
    const { u } = p;
    const pos = u.position ? POSITION[u.position] : null;
    return (
      <PreviewCard
        art={<img src={unitImageUrl("icon", u.id)} alt="" />}
        title={gameName(u.name_en, u.name) || `#${u.id}`}
        subtitle={altName(u.name_en, u.name) || undefined}
        badges={p.tags.length ? p.tags.map((t) => <span className="hub-badge" key={t}>{t}</span>) : undefined}
        facts={[
          [T("Rarity", "レア"), rarityName(u.rarity)],
          [T("Class", "クラス"), p.cls || "—"],
          [T("Position", "配置"), pos ? T(...pos) : "—"],
          [T("Added", "実装"), u.implementation_date ?? "—"],
        ]}
      />
    );
  }
  const { e } = p;
  return (
    <PreviewCard
      art={<img src={spriteUrl(e.pattern_id)} alt="" style={{ objectFit: "contain" }} />}
      title={`${e.type.charAt(0)}${e.type.slice(1).toLowerCase()} #${e.id}`}
      subtitle={[e.boss && T("Boss", "ボス"), e.sky && T("Flying", "飛行"), e.damage_type].filter(Boolean).join(" · ")}
      facts={[
        ["HP", e.hp.toLocaleString()],
        [T("ATK", "攻撃"), e.attack.toLocaleString()],
        [T("DEF", "防御"), (e.armor_defense ?? 0).toLocaleString()],
        [T("MR", "魔耐"), `${e.magic_defense ?? 0}`],
      ]}
    />
  );
}
