// The unit list's search keywords for game-hub's compileQuery.
import {
  QUERY_OP_LABEL, queryCompare, queryCompareText, splitQueryComparison,
  type QueryFieldHandler, type QueryMessages, type QueryOp, type QuerySpec,
} from "@altterisk/game-hub";
import { buffAmount } from "./buffValue";
import { baseRarity, hasTrait } from "./unitFilters";
import { getLang } from "./i18n";
import type { BuffRow, Localisation, UnitIndexEntry } from "./types";

export interface UnitQueryData {
  loc: Localisation | null | undefined;
  /** buff_index rows by unit id, once loaded */
  buffs: Map<number, BuffRow[]> | null;
  /** search_text.json, once loaded */
  text: Record<string, string> | null;
  bondQuest: Set<number> | null;
}

const T = (en: string, ja: string) => (getLang() === "ja" ? ja : en);
const op = (o: QueryOp) => QUERY_OP_LABEL[o];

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
const BUFF_STATS = new Set(Object.values(BUFF_ALIAS));
const statOf = (v: string): string | null => {
  const s = BUFF_ALIAS[v.toLowerCase()] ?? v.toUpperCase().replace(/[\s-]+/g, "_");
  return BUFF_STATS.has(s) ? s : null;
};

const TRAITS = new Set(["hero", "support", "crossover", "no_aw2", "no_aff150", "third_scene", "trading_post"]);
const TRAIT_ALIAS: Record<string, string> = { collab: "crossover", noaw2: "no_aw2", bond: "third_scene", trade: "trading_post" };

/** Field names whose data loads lazily. */
export const BUFF_FIELDS = ["buff", "b", "skill", "ability", "self", "team"];
export const TEXT_FIELDS = ["o", "text"];

export const queryMessages = (): Partial<QueryMessages> => (getLang() === "ja" ? {
  unclosedQuote: "引用符が閉じていません。",
  unclosedBracket: "括弧が閉じていません。",
  strayBracket: "閉じ括弧に対応する開き括弧がありません。",
  unknownField: (f, raw) => `不明なキーワード「${f}」(${raw})`,
  fieldError: (raw, m) => `${raw}: ${m}`,
  and: "かつ", or: "または", not: "以外",
} : {});

const num = (v: string) => (v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

function numberField(name: [string, string], get: (u: UnitIndexEntry) => number | null | undefined): QueryFieldHandler<UnitIndexEntry> {
  return (o, v) => {
    const n = num(v);
    if (n == null) return T("needs a number", "数値が必要です");
    return { test: (u) => { const x = get(u); return x != null && queryCompare(o, x, n); }, label: `${T(...name)} ${op(o)}${n}` };
  };
}

export function unitQuerySpec(data: UnitQueryData): QuerySpec<UnitIndexEntry> {
  const loc = data.loc;
  const nameHay = (u: UnitIndexEntry) =>
    [String(u.id), u.name || "", u.name_en || "", u.class || "", (u.class && loc?.classes[u.class]) || ""].join(" ").toLowerCase();

  const rarity: QueryFieldHandler<UnitIndexEntry> = (o, v) => {
    const want = RARITY_ALIAS[v.toLowerCase()] ?? v.toLowerCase();
    const rank = RARITY_ORDER.findIndex((x) => x.startsWith(want));
    if (rank < 0) return T("unknown rarity", "不明なレア度");
    const label = `${T("rarity", "レア度")} ${op(o)}${RARITY_ORDER[rank]}`;
    return {
      label,
      test: (u) => {
        const r = RARITY_ORDER.indexOf(baseRarity(u.rarity || "").toLowerCase());
        return r >= 0 && queryCompare(o === ":" ? "=" : o, r, rank);
      },
    };
  };
  const cls: QueryFieldHandler<UnitIndexEntry> = (o, v) => {
    const w = v.toLowerCase();
    const hit = (s?: string | null) => !!s && (o === "=" ? s.toLowerCase() === w : s.toLowerCase().includes(w));
    return { label: `${T("class", "クラス")} ${v}`, test: (u) => (u.class_names || []).some((c) => hit(c) || hit(loc?.classes[c])) !== (o === "!=") };
  };
  const tag: QueryFieldHandler<UnitIndexEntry> = (o, v) => {
    const w = v.toLowerCase();
    return {
      label: `${T("tag", "タグ")} ${v}`,
      test: (u) => (u.tags || []).some((t) => [t, loc?.tags[t], loc?.races[t]].some((l) => !!l && (o === "=" ? l.toLowerCase() === w : l.toLowerCase().startsWith(w)))) !== (o === "!="),
    };
  };
  const year = numberField(["released", "実装年"], (u) => u.release_year);
  const buff = (key: string): QueryFieldHandler<UnitIndexEntry> => (_o, v) => {
    const { name, op: bop, num: n } = splitQueryComparison(v);
    const stat = statOf(name);
    if (!stat) return T("unknown effect", "不明な効果");
    const scope = { skill: T(" (skill)", " (スキル)"), ability: T(" (ability)", " (アビリティ)"), self: T(" on itself", " 自身"), team: T(" on allies", " 味方") }[key] ?? "";
    return {
      label: `${name}${bop ? ` ${op(bop)}${n}` : ""}${scope}`,
      test: (u) => (data.buffs?.get(u.id) || []).some((r) => {
        if (r.stat !== stat) return false;
        if (key === "skill" && r.ns !== "skill") return false;
        if (key === "ability" && r.ns === "skill") return false;
        const tgt = String(r.tgt ?? "").toLowerCase();
        if (key === "self" && !/^self\b/.test(tgt)) return false;
        if (key === "team" && (/^self\b/.test(tgt) || /enem/.test(tgt))) return false;
        return bop == null || queryCompare(bop, buffAmount(r), n!);
      }),
    };
  };
  const text: QueryFieldHandler<UnitIndexEntry> = (_o, v) => {
    const w = v.toLowerCase();
    return { label: `${T("text", "説明文")} "${v}"`, test: (u) => (data.text?.[String(u.id)] || "").toLowerCase().includes(w) };
  };

  const fields: Record<string, QueryFieldHandler<UnitIndexEntry>> = {
    r: rarity, rarity,
    c: cls, class: cls,
    t: tag, tag,
    pos: (o, v) => ({ label: `${T("position", "配置")} ${v}`, test: (u) => (u.position === v.toLowerCase()) !== (o === "!=") }),
    g: (o, v) => {
      const g = v.toLowerCase().startsWith("f") ? "female" : v.toLowerCase().startsWith("m") ? "male" : null;
      if (!g) return T("female or male", "female か male");
      return { label: g === "female" ? T("female", "女性") : T("male", "男性"), test: (u) => (String(u.gender ?? "").toLowerCase() === g) !== (o === "!=") };
    },
    year, y: year,
    date: (o, v) => ({
      label: `${T("released", "実装日")} ${op(o)}${v}`,
      test: (u) => !!u.implementation_date && (o === ":" ? u.implementation_date.startsWith(v) : queryCompareText(o, u.implementation_date.slice(0, v.length), v)),
    }),
    id: numberField(["id", "ID"], (u) => u.id),
    cost: numberField(["cost", "コスト"], (u) => u.cost_min),
    hp: numberField(["HP", "HP"], (u) => u.hp),
    atk: numberField(["ATK", "攻撃"], (u) => u.atk),
    def: numberField(["DEF", "防御"], (u) => u.def),
    get: (o, v) => {
      const w = v.toLowerCase();
      const test = (u: UnitIndexEntry) => ((u.summon || []) as string[]).includes(w)
        || (w === "event" && u.acquisition === "event") || ((w === "gacha" || w === "summon") && u.acquisition === "gacha_paid");
      return { label: `${T("obtained", "入手")} ${v}`, test: (u) => test(u) !== (o === "!=") };
    },
    is: (o, v) => {
      const w = v.toLowerCase();
      const trait = TRAIT_ALIAS[w] ?? w;
      if (w !== "npc" && w !== "aw2" && !TRAITS.has(trait)) return T("unknown trait", "不明な特徴");
      const test = (u: UnitIndexEntry) => (w === "npc" ? !!u.npc : w === "aw2" ? !!u.aw2_branches : hasTrait(u, trait, data.bondQuest));
      return { label: v, test: (u) => test(u) !== (o === "!=") };
    },
    o: text, text,
  };
  for (const k of BUFF_FIELDS) fields[k] = buff(k);
  fields.pool = fields.get;
  fields.position = fields.pos;
  fields.gender = fields.g;
  fields.n = fields.name = (_o, v) => ({ label: `"${v}"`, test: (u) => nameHay(u).includes(v.toLowerCase()) });

  return {
    fields,
    text: (v) => ({ label: `"${v}"`, test: (u) => nameHay(u).includes(v.toLowerCase()) }),
    messages: queryMessages(),
  };
}
