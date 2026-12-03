// The unit list's search keywords on top of the generic query parser (query.ts).
import { compareNumber, compareText, queryTerms, type QueryNode, type TermTest } from "./query";
import { buffAmount } from "./buffValue";
import { baseRarity, hasTrait } from "./unitFilters";
import type { BuffRow, Localisation, UnitIndexEntry } from "./types";

export interface UnitQueryData {
  loc: Localisation | null | undefined;
  /** buff_index rows by unit id, when the query uses a buff keyword */
  buffs: Map<number, BuffRow[]> | null;
  /** search_text.json, when the query uses o: */
  text: Record<string, string> | null;
  bondQuest: Set<number> | null;
}

const RARITY_ORDER = ["iron", "bronze", "silver", "gold", "platinum", "sapphire", "black"];
const RARITY_ALIAS: Record<string, string> = { plat: "platinum", p: "platinum", b: "black", g: "gold", s: "silver" };

// buff keyword value -> buff_index stat key
const BUFF_ALIAS: Record<string, string> = {
  atk: "ATK", attack: "ATK", def: "DEF", defense: "DEF", hp: "HP", mr: "MR",
  range: "RNG", rng: "RNG",
  pad: "PAD_REDUCTION", cdr: "CDR", cooldown: "CDR", cd: "CDR",
  atkdown: "ATK_DEBUFF", defdown: "DEF_DEBUFF", mrdown: "MR_DEBUFF",
  padup: "PAD_DEBUFF", amp: "DMG_AMP", damage: "DMG_AMP",
  makai: "MAKAI", tenkai: "TENKAI", weather: "WEATHER", deepsea: "DEEPSEA", water: "DEEPSEA",
  status: "STATUS", stealth: "STEALTH", taunt: "TAUNT", evasion: "EVASION", dodge: "EVASION",
  nullify: "NULLIFY", invuln: "INVULN", invincible: "INVULN", barrier: "BARRIER", overheal: "OVERHEAL",
  limit: "LIMIT", hpcut: "HPCUT", timestop: "TIMESTOP", autoskill: "AUTOSKILL", assassinate: "ASSASSINATE",
  placetype: "PLACETYPE", tokenmove: "TOKENMOVE", placement: "PLACEMENT", token: "PLACEMENT",
  cost: "COST_UP", up: "COST_UP", reflect: "CANT_REFLECT", revive: "REVIVE", redeploy: "REVIVE",
  drop: "DROP", gold: "DROP", possession: "POSSESSION",
};
const statOf = (v: string): string => BUFF_ALIAS[v.toLowerCase()] ?? v.toUpperCase().replace(/[\s-]+/g, "_");

const TRAIT_ALIAS: Record<string, string> = { collab: "crossover", crossover: "crossover", noaw2: "no_aw2", bond: "third_scene", trade: "trading_post" };

/** Keys whose data the query needs loaded. */
export function queryNeeds(q: QueryNode): { buffs: boolean; text: boolean; bondQuest: boolean } {
  const ts = queryTerms(q);
  return {
    buffs: ts.some((t) => t.key && BUFF_KEYS.has(t.key)),
    text: ts.some((t) => t.key === "o" || t.key === "text"),
    bondQuest: ts.some((t) => t.key === "is" && /^bond|third/.test(t.value)),
  };
}

/** Whether the query is plain words only (a name search). */
export const isPlainQuery = (q: QueryNode) => queryTerms(q).every((t) => t.key === null);

/** Keys the query uses that mean nothing here. */
export const unknownKeys = (q: QueryNode) =>
  [...new Set(queryTerms(q).map((t) => t.key).filter((k): k is string => !!k && !KNOWN.has(k)))];

const BUFF_KEYS = new Set(["buff", "b", "skill", "ability", "self", "team"]);
const KNOWN = new Set([...BUFF_KEYS, "r", "rarity", "c", "class", "t", "tag", "pos", "position", "g", "gender",
  "year", "y", "date", "id", "cost", "hp", "atk", "def", "get", "pool", "is", "o", "text", "n", "name"]);

function nameHay(u: UnitIndexEntry, loc: Localisation | null | undefined): string {
  return [String(u.id), u.name || "", u.name_en || "", u.class || "", (u.class && loc?.classes[u.class]) || ""].join(" ");
}

// "buff:atk>=20" arrives as key buff, value "atk>=20": split it into the stat
// and an optional amount comparison
function buffParts(term: { op: string; value: string }): { stat: string; op: string; num: string | null } {
  const m = term.value.match(/^([a-z_\s-]+?)(>=|<=|!=|=|>|<)(-?\d+(?:\.\d+)?)$/i);
  if (m) return { stat: statOf(m[1]), op: m[2], num: m[3] };
  return { stat: statOf(term.value), op: ":", num: null };
}

export function unitTermTest(data: UnitQueryData): TermTest<UnitIndexEntry> {
  return (u, term) => {
    const { key, op, value } = term;
    const v = value.toLowerCase();
    switch (key) {
      case null: case "n": case "name":
        return compareText(nameHay(u, data.loc), ":", value);
      case "id": return compareNumber(u.id, op, value);
      case "r": case "rarity": {
        const want = RARITY_ALIAS[v] ?? v;
        const r = baseRarity(u.rarity || "").toLowerCase();
        if (op === ":" || op === "=") return r.startsWith(want);
        const a = RARITY_ORDER.indexOf(r);
        const b = RARITY_ORDER.findIndex((x) => x.startsWith(want));
        return a >= 0 && b >= 0 && compareNumber(a, op, String(b));
      }
      case "c": case "class":
        return (u.class_names || []).some((c) => compareText(c, op, value) || compareText(data.loc?.classes[c], op, value));
      case "t": case "tag": {
        const labels = (u.tags || []).flatMap((t) => [t, data.loc?.tags[t] || "", data.loc?.races[t] || ""]);
        return labels.some((l) => l && (op === "=" ? l.toLowerCase() === v : l.toLowerCase().startsWith(v)));
      }
      case "pos": case "position": return compareText(u.position, op === ":" ? "=" : op, value);
      case "g": case "gender": return String(u.gender ?? "").toLowerCase().startsWith(v.slice(0, 1) === "f" ? "f" : v.slice(0, 1) === "m" ? "m" : v);
      case "year": case "y": return compareNumber(u.release_year, op, value);
      case "date": return op === ":" ? (u.implementation_date || "").startsWith(value) : compareText(u.implementation_date, op, value);
      case "cost": return compareNumber(u.cost_min, op, value);
      case "hp": return compareNumber(u.hp, op, value);
      case "atk": return compareNumber(u.atk, op, value);
      case "def": return compareNumber(u.def, op, value);
      case "get": case "pool": {
        if (((u.summon || []) as string[]).includes(v)) return true;
        if (v === "event") return u.acquisition === "event";
        if (v === "gacha" || v === "summon") return u.acquisition === "gacha_paid";
        return false;
      }
      case "is": {
        if (v === "npc") return !!u.npc;
        if (v === "aw2") return !!u.aw2_branches;
        return hasTrait(u, TRAIT_ALIAS[v] ?? v, data.bondQuest);
      }
      case "o": case "text":
        return compareText(data.text?.[String(u.id)], ":", value);
      case "buff": case "b": case "skill": case "ability": case "self": case "team": {
        const { stat, op: bop, num } = buffParts(term);
        const rows = (data.buffs?.get(u.id) || []).filter((r) => {
          if (r.stat !== stat) return false;
          if (key === "skill" && r.ns !== "skill") return false;
          if (key === "ability" && r.ns === "skill") return false;
          const tgt = String(r.tgt ?? "").toLowerCase();
          if (key === "self" && !/^self\b/.test(tgt)) return false;
          if (key === "team" && (/^self\b/.test(tgt) || /enem/.test(tgt))) return false;
          return true;
        });
        if (!rows.length) return false;
        if (num == null) return true;
        return rows.some((r) => compareNumber(buffAmount(r), bop as never, num));
      }
      default: return undefined;
    }
  };
}
