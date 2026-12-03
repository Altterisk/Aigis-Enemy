// The unit list's search keywords for game-hub's compileQuery.
import {
  QUERY_MESSAGES_JA, QUERY_OP_LABEL, queryCompare, queryDateField, queryFlagField, queryNumberField, queryOptionField, queryOptions,
  queryTextField, splitQueryComparison,
  type QueryFieldHandler, type QueryFlag, type QueryMessages, type QueryOp, type QueryOption, type QuerySpec,
} from "@altterisk/game-hub";
import { textMatch } from "@altterisk/game-hub/filters";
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

export const queryMessages = (): Partial<QueryMessages> => (getLang() === "ja" ? QUERY_MESSAGES_JA : {});

export function unitQuerySpec(units: readonly UnitIndexEntry[], data: UnitQueryData): QuerySpec<UnitIndexEntry> {
  const loc = data.loc;
  const ja = getLang() === "ja";
  const once = <X,>(f: () => X) => { let v: X | undefined; return () => (v ??= f()); };
  const present = (f: (u: UnitIndexEntry) => readonly (string | null | undefined)[] | undefined) =>
    [...new Set(units.flatMap((u) => f(u) ?? []).filter((v): v is string => !!v))].sort();
  // a JP name and its English one both answer; shown in the page's language
  const named = (values: string[], en: (v: string) => string | undefined): QueryOption[] => values.map((v) => {
    const e = en(v);
    return { value: v, label: ja ? v : e ?? v, names: e ? [v, e] : [v] };
  });
  const classes = once(() => named(present((u) => u.class_names), (c) => loc?.classes[c]));
  const tags = once(() => named(present((u) => u.tags), (t) => loc?.tags[t] ?? loc?.races[t]));
  const genders = (): QueryOption[] => [
    { value: "female", label: T("female", "女性"), names: ["female", "女性"] },
    { value: "male", label: T("male", "男性"), names: ["male", "男性"] },
  ];
  const pools = queryOptions(["standard", "empire", "hero", "seasonal", "collab", "paid", "event", "gacha"]);
  pools[pools.length - 1].names = ["gacha", "summon"];
  const poolsOf = (u: UnitIndexEntry): string[] => [
    ...((u.summon || []) as string[]),
    ...(u.acquisition === "event" ? ["event"] : u.acquisition === "gacha_paid" ? ["gacha"] : []),
  ];
  const nameHay = (u: UnitIndexEntry) => [u.id, u.name, u.name_en, u.class, u.class && loc?.classes[u.class]];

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
  const year = queryNumberField(T("released", "実装年"), (u: UnitIndexEntry) => u.release_year);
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
  // is:hero, is:collab, is:aw2 ...
  const flags: Record<string, QueryFlag<UnitIndexEntry>> = {
    npc: { label: "npc", test: (u) => !!u.npc },
    aw2: { label: "aw2", test: (u) => !!u.aw2_branches },
  };
  // shown by the short word people type (collab, bond) rather than the trait's own name
  const short = (t: string) => Object.keys(TRAIT_ALIAS).find((a) => TRAIT_ALIAS[a] === t) ?? t;
  for (const t of TRAITS) flags[t] = { label: short(t), test: (u) => hasTrait(u, t, data.bondQuest) };

  const fields: Record<string, QueryFieldHandler<UnitIndexEntry>> = {
    r: rarity,
    c: queryOptionField(T("class", "クラス"), classes, (u) => u.class_names || []),
    t: queryOptionField(T("tag", "タグ"), tags, (u) => u.tags || []),
    pos: queryOptionField(T("position", "配置"), () => queryOptions(["melee", "ranged", "omni", "anywhere"]), (u) => (u.position ? [u.position] : [])),
    g: queryOptionField(T("gender", "性別"), genders, (u) => [String(u.gender ?? "").toLowerCase()]),
    year,
    date: queryDateField(T("released", "実装日"), (u) => u.implementation_date),
    id: queryNumberField("ID", (u) => u.id),
    cost: queryNumberField(T("cost", "コスト"), (u) => u.cost_min),
    hp: queryNumberField("HP", (u) => u.hp),
    atk: queryNumberField(T("ATK", "攻撃"), (u) => u.atk),
    def: queryNumberField(T("DEF", "防御"), (u) => u.def),
    get: queryOptionField(T("obtained", "入手"), () => pools, poolsOf),
    is: queryFlagField(flags, TRAIT_ALIAS),
    o: queryTextField(T("text", "説明文"), (u) => [data.text?.[String(u.id)]]),
    name: queryTextField(T("name", "名前"), nameHay),
  };
  for (const k of BUFF_FIELDS) fields[k] = buff(k);

  return {
    fields,
    // longer spellings
    aliases: { rarity: "r", class: "c", tag: "t", y: "year", pool: "get", position: "pos", gender: "g", text: "o", n: "name" },
    text: (v) => ({ label: `"${v}"`, test: (u) => textMatch(v, nameHay(u)) }),
    messages: queryMessages(),
  };
}
