// Quick search entries and link hover cards for the hub shell (SiteShell search, EntityPreview).
import { PreviewCard, compileQuery, type SearchEntry } from "@altterisk/game-hub";
import { unitQuerySpec } from "./unitQuery";
import { loadJSONFile as loadJSON, spriteUrl, tagName, unitImageUrl, type EventInfoEntry } from "./data";
import { RACE_LABELS, TAG_LABELS } from "./tagLabels";
import { altName, gameName, getLang, rarityName } from "./i18n";
import type { GlobalEnemy, Localisation, StageIndexEntry, UnitIndexEntry } from "./types";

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

/** A typed unit query (one with keywords) as a first result that opens the unit list with it. */
export function unitQuerySuggest(text: string): SearchEntry[] {
  const c = compileQuery(text, unitQuerySpec({ loc: null, buffs: null, text: null, bondQuest: null }));
  if (!c.fields.size) return [];
  return [{
    name: `${T("Units matching:", "ユニット検索:")} ${c.label}`,
    alt: c.errors.length ? [c.errors.join(" ")] : undefined,
    kind: T("Search", "検索"),
    href: `/units?q=${encodeURIComponent(text)}`,
  }];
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
