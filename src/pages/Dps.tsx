// /dps -- single-unit DPS calculator with a step-by-step breakdown.
//
// Inputs: the unit (class tier, level, skill + stage, affection), the enemy's
// HP / DEF / MR, the unit's own conditional effects (ability 1 damage
// modifiers such as Archer vs flying, ability 22 true-damage chance, ability
// 83/110/161 conditional ATK), and BUFFERS: picking a unit as a buffer
// applies every buff_index row of its chosen class tier / skill that reaches
// the calculated unit (sortie/deployment ATK, other ATK, enemy DEF / MR
// debuff, enemy damage taken, PAD), plus the abilities it grants through
// ability 189 (ability_configs.json), each row with its own off switch.
//
// Conditions work like /costgen: every condition atom that appears in the
// unit's own effects, its selected skill or the picked buffs becomes ONE
// shared control -- a checkbox (enemy is flying, enemy race X, enemy tag X,
// blocking, ...) or a slider (enemy HP %, own HP %, counts). Atoms that are
// facts about the calculated unit (gender, class type, race, genus, faction,
// identity, prince, melee/ranged, rarity, owner) are decided from its data
// and get no control.
//
// Data meanings used here:
//  * base ATK = floor(stat x ATK mod%) + floor(affection x ATK mod%), the
//    same numbers the unit page's stat box shows (ATK mod = ability 13
//    inherent/self; affection type 2 raw x1.2 full bloom / x0.5 half).
//  * interval = classes[].attack_interval, full attack cycle @60fps.
//  * skill: ungated self type-2 row = self ATK (mul3_cap ?? mul3), type 7
//    add = hits, type 22 add = targets, 38/39/93 = magic/true/physical.
//  * ability 1: p1 = percent applied on hit, p2 = proc chance %.
//  * buff rows: `x` = target filter, `ax` = owner-side gate.
//  * DEF/MR debuff rows: v = percent of the stat removed (fl = flat).
//  * damage taken: skill 236 + ability 221 share one group, 235 is its own.
//  * stacking: within a buff group rows sharing an ability _Param4 stack key
//    keep only the highest; the group then follows its influenceLabels.ts
//    selection rule (ability 70 additive, Type-A/B/C highest, 235 new
//    instance); groups without a rule keep the highest.
//  * PAD = class.attack_wait; interval = class.attack_interval - attack_wait
//    + effective PAD. Skill 14 replaces PAD with `add` frames (an ally's Set
//    PAD over the unit's own, lowest within each); percent reductions
//    (ability 91/270/302) are each taken from that value and only the
//    strongest applies; ability 18 is a per-attack chance of PAD 0.
//  * ability 210: one shot per extend 属性 entry, each with its own damage
//    type (物理 / 魔法 / 貫通); without a skill attack count the damaging
//    shots are the hits per attack. A skill's 38/39/93 covers every shot.
//  * possession (【所持効果】, 1st barrack) and War God Blessing rows are
//    switched on per carrier / item; rows sharing a _Param4 stack key keep
//    the highest, different keys add.
// NOT decoded (page controls, never decided in code): the physical damage
// floor, how separate buff groups combine (multiply vs add), ability 83's
// value shape, and how several damage modifiers combine.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { affectionStat, loadJSONFile, unitImageUrl, useAbilityConfigs, usePossessionBuffs, useUnitDetail, useUnits, useExprNames, useWarGodBlessings } from "../data";
import { influenceSelectionRule } from "../influenceLabels";
import { HumanText, plainConditionText } from "../components";
import { humanize } from "../humanize";
import type { AbilityInfluence, BuffRow, PossessionBuffs, SkillStage, Unit, UnitClass, UnitSkill, WarGodBlessings } from "../types";
import { copyText } from "@altterisk/game-hub";
import { both, controlsOf, evaluate, isAlways, targetFacts, type Control, type EvalCtx, type Tri } from "../condEval";
import { base64url, packJson, unpackJson } from "@altterisk/game-hub/codec";
import { gameName, getLang, useL } from "../i18n";
import { useUiStore } from "../store";

// breakdown step names in Japanese (steps are built in English; the page swaps the fixed ones)
const STEP_JA: Record<string, string> = {
  "Affection ATK": "好感度の攻撃力", "Skill self ATK": "スキルの自己攻撃力", "Flat ATK buffs": "固定値の攻撃力バフ",
  "Effective ATK": "実効攻撃力", "Enemy DEF after debuffs": "デバフ後の敵の防御力", "Physical hit": "物理ダメージ",
  "Enemy MR after debuffs": "デバフ後の敵の魔法耐性", "Magic hit": "魔法ダメージ", "True-damage hit": "貫通ダメージ",
  "Enemy damage taken": "敵の被ダメージ", "Set PAD": "攻撃後の待ち時間固定", "Hits per attack": "1回の攻撃のヒット数",
  "Attack interval": "攻撃間隔", "DPS per target": "対象1体あたりのDPS", "Average per hit": "1ヒットの平均",
};

type SlotKey = "none" | "base" | "class_evolved" | "awakened";
type Combine = "multiply" | "add";

const SLOT_LABEL: Record<SlotKey, string> = {
  none: "No skill",
  base: "Normal skill",
  class_evolved: "Class-change skill",
  awakened: "Awakened skill",
};
const CC_LABEL = ["Base", "CC", "AW", "2nd AW A", "2nd AW B"];


// ---------------------------------------------------------------- unit-side data

// Stable keys for remembered toggles: a short hash of what a row IS (its
// source, influence id, values and conditions), never its position in a list,
// so a shared link keeps pointing at the same row after a data re-export.
function hashKey(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// distinct key per identical-content row within one list ("~2", "~3", ...)
function keyer() {
  const seen = new Map<string, number>();
  return (text: string) => {
    const k = hashKey(text);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return n > 1 ? `${k}~${n}` : k;
  };
}

function abilityRows(u: Unit, cl: UnitClass): { src: string; r: AbilityInfluence }[] {
  const ab = cl.cc >= 2 ? u.abilities?.awakened : u.abilities?.default;
  return [
    ...(cl.class_ability_influences || []).map((r) => ({ src: "class attribute", r })),
    ...((ab?.influences || []) as AbilityInfluence[]).map((r) => ({ src: cl.cc >= 2 ? "awakened ability" : "ability", r })),
  ];
}

// ability 13 inherent/self ATK mod (percent of normal); class row wins
function atkModPct(u: Unit, cl: UnitClass): number | null {
  const pick = (rows: AbilityInfluence[] | undefined) =>
    (rows || []).find((r) => r.invoke === "inherent" && r.target === "self" && r.influence_type === 13);
  const ab = cl.cc >= 2 ? u.abilities?.awakened : u.abilities?.default;
  const r = pick(cl.class_ability_influences) ?? pick(ab?.influences as AbilityInfluence[] | undefined);
  return r ? r.params?.[0] ?? 0 : null;
}

function affectionAtk(u: Unit, cl: UnitClass): number {
  const b = (u.affection_bonuses || []).find((x) => x.type === 2);
  if (!b) return 0;
  const group = u.classes.filter((c) => (cl.cc >= 2 ? c.cc >= 2 : c.cc < 2));
  const full = Math.max(...group.map((c) => c.max_level ?? 0)) > 50;
  return affectionStat(b, full);
}

interface OwnEffect {
  key: string;
  src: string;
  type: number;
  label: string;
  cond: string;
  exprs: string[]; // raw conditions (command, activate_command)
  kind: "dmg" | "atk_pct" | "count" | "true_chance" | "pad_zero";
  // percent (dmg: total %, atk_pct: +%, count: +% per count, true_chance: chance %)
  value: number;
  chance?: number;
  cap?: number;
  countLabel?: string;
}

// extend caps sometimes arrive glued to the next key ("110cntType=...")
function extCap(v: unknown): number | undefined {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

// what a count-based ability counts (extend cntType)
function counterText(v: unknown, fallback: string): string {
  const raw = String(v ?? "").replace(/^\d+cntType=/, "");
  if (!raw || /^\d+$/.test(raw)) return fallback;
  if (/^GetDefeatsCountOfPlayer\(\$UnitId\)$/.test(raw)) return "counts this unit's own deaths";
  if (/GetDefeatsCountOfPlayer\(\)\s*\+\s*GetDefeatsCountOfToken\(\)/.test(raw)) return "counts allied deaths (units + tokens)";
  if (/GetDefeatsCountOfEnemyByPlayer/.test(raw)) return "counts enemies defeated (units + tokens)";
  return `counts ${raw}`;
}

function ownEffects(u: Unit, cl: UnitClass): OwnEffect[] {
  const out: OwnEffect[] = [];
  const nextKey = keyer();
  abilityRows(u, cl).forEach(({ src, r }) => {
    const t = r.influence_type;
    if (r.target !== "self") return;
    const p = (r.params || []) as number[];
    const cond = [humanize(r.command), humanize(r.activate_command)].filter(Boolean).join(" AND ") || "always";
    const exprs = [r.command, r.activate_command].filter((x): x is string => !isAlways(x));
    const key = nextKey([src, r.influence_type, r.invoke, JSON.stringify(r.params ?? []),
      r.command ?? "", r.activate_command ?? ""].join("|"));
    if (t === 1) {
      out.push({ key, src, type: 1, label: "Damage modifier on hit", cond, exprs,
        kind: "dmg", value: p[0] ?? 100, chance: p[1] ?? 100 });
    } else if (t === 18) {
      out.push({ key, src, type: 18, label: "Attack again without PAD (chance)", cond, exprs, kind: "pad_zero", value: p[0] ?? 0 });
    } else if (t === 22) {
      out.push({ key, src, type: 22, label: "True damage chance", cond, exprs, kind: "true_chance", value: p[0] ?? 0 });
    } else if (t === 83) {
      out.push({ key, src, type: 83, label: "Conditional ATK buff (invisible)", cond, exprs, kind: "atk_pct", value: p[0] ?? 0 });
    } else if (t === 110) {
      // the command picks which allies count; the count itself is a slider
      out.push({ key, src, type: 110, label: "ATK per matching unit", cond: `counts units where: ${cond}`, exprs: [],
        kind: "count", value: p[0] ?? 0, cap: p[1], countLabel: "units" });
    } else if (t === 161) {
      const ext = (r.extend || {}) as Record<string, unknown>;
      out.push({ key, src, type: 161, label: "ATK per kill", cond: counterText(ext.cntType ?? ext.mulLim, cond), exprs: [],
        kind: "count", value: p[0] ?? 0, cap: extCap(ext.mulLim), countLabel: "kills" });
    } else if (t === 165) {
      // 165 is the ATK row (164 = HP, 166 = DEF)
      const ext = (r.extend || {}) as Record<string, unknown>;
      out.push({ key, src, type: 165, label: "ATK per death", cond: counterText(ext.cntType ?? ext.mulLim, cond), exprs: [],
        kind: "count", value: p[0] ?? 0, cap: extCap(ext.mulLim), countLabel: "deaths" });
    }
  });
  return out;
}

// Ability 210 makes one attack several shots, one per extend 属性 entry, and
// may list one missile per shot (extend ミサイルID); a missile marked `empty`
// deals no damage and only pads the attack's timing. Returns the shot count
// and how many of them deal damage, for the rows active in `ctx`.
// 属性 word -> attack attribute as the calc names it ("" = the class's own)
const SHOT_ATTR: Record<string, string> = { 物理: "physical", 魔法: "magical", 貫通: "fixed damage" };

function shotPattern(u: Unit, cl: UnitClass, ctx: EvalCtx): { shots: number; damaging: number; attrs: string[] } | null {
  for (const { r } of abilityRows(u, cl)) {
    if (r.influence_type !== 210) continue;
    const ok = [r.command, r.activate_command].filter((x): x is string => !isAlways(x))
      .reduce<Tri>((acc, x) => both(acc, evaluate(x, ctx)), true);
    if (ok !== true) continue;
    const raw = (r.extend as Record<string, unknown> | undefined)?.["ミサイルID"];
    const ids: unknown[] = Array.isArray(raw) ? raw : [];
    const missiles = (r.missiles || {}) as Record<string, { empty?: boolean }>;
    // one shot per 属性 entry; ids past that count are ignored (Belladonna's
    // list ends in an extra ""), a blank id inside it is the normal missile
    const attrs = (r.extend as Record<string, unknown> | undefined)?.["属性"];
    const n = Array.isArray(attrs) && attrs.length ? attrs.length : ids.filter((id) => String(id).trim() !== "").length;
    if (!n) continue;
    const shots = Array.from({ length: n }, (_, i) => String(ids[i] ?? "").trim());
    const words = Array.isArray(attrs) ? attrs.map(String) : [];
    const hit = shots.map((id) => !id || !missiles[id]?.empty);
    return {
      shots: n,
      damaging: hit.filter(Boolean).length,
      // the attribute of each damaging shot, in order
      attrs: shots.map((_, i) => SHOT_ATTR[words[i]] ?? "").filter((_, i) => hit[i]),
    };
  }
  return null;
}

interface SkillFacts {
  atkMul: number;
  hits: number | null;
  targets: number | null;
  setPad: number | null;

  attr: string | null;
  duration: number | null;
  cooldown: number | null;
}

function skillFacts(s: SkillStage | undefined, ctx: EvalCtx): SkillFacts {
  if (!s) return { atkMul: 1, hits: null, targets: null, setPad: null, attr: null, duration: null, cooldown: null };
  const live = (s.influences || []).filter((r) => !r.activate_if || evaluate(r.activate_if, ctx) === true);
  const self = (t: number) => live.filter((r) => r.influence_type === t && r.target === "self");
  const atkRows = self(2);
  const atk = atkRows.find((r) => r.tag === "[ATK]") ?? atkRows[0];
  const v = atk ? atk.mul3_cap ?? atk.mul3 : undefined;
  const has = (t: number) => live.some((r) => r.influence_type === t);
  return {
    atkMul: v != null ? v / 100 : 1,
    hits: self(7)[0]?.add ?? null,
    targets: self(22)[0]?.add ?? null,
    // skill 14 on the caster itself: Set PAD to `add` frames
    setPad: self(14).length ? Math.min(...self(14).map((r) => r.add ?? 0)) : null,
    attr: has(39) ? "fixed damage" : has(38) ? "magical" : has(93) ? "physical" : null,
    duration: s.duration_max ?? s.duration ?? null,
    cooldown: s.cooldown ?? null,
  };
}

// ---------------------------------------------------------------- buffs

type Cat = "SORTIE" | "ATK" | "DEF_DEBUFF" | "MR_DEBUFF" | "DMG_AMP" | "PAD" | "GRANT";
const CATS: { k: Cat; label: string }[] = [
  { k: "SORTIE", label: "Sortie / deployment ATK" },
  { k: "ATK", label: "Other ATK buffs" },
  { k: "DEF_DEBUFF", label: "Enemy DEF debuff" },
  { k: "MR_DEBUFF", label: "Enemy MR debuff" },
  { k: "DMG_AMP", label: "Enemy damage taken" },
  { k: "PAD", label: "PAD (post-attack delay)" },
  { k: "GRANT", label: "Granted abilities" },
];
const isSortie = (r: BuffRow) => !!r.grp && /^(sortie|deploy)_atk$/.test(r.grp);
function catOf(r: BuffRow): Cat | null {
  if (r.stat === "ATK") return isSortie(r) ? "SORTIE" : "ATK";
  if (r.stat === "PAD_REDUCTION") return "PAD";
  if (r.stat === "DEF_DEBUFF" || r.stat === "MR_DEBUFF" || r.stat === "DMG_AMP") return r.stat;
  return null;
}
const enemySide = (r: BuffRow) => r.stat === "DEF_DEBUFF" || r.stat === "MR_DEBUFF" || r.stat === "DMG_AMP";
const SKILL_ADDITIVE_PCT = new Set([204]);
const ABILITY_MULTIPLIER_PCT = new Set([134, 135, 136, 155, 156, 157, 158, 197, 198, 199, 207, 221, 289]);
// groups whose rows add up across stack keys (possession and War God Blessing
// ATK: rows sharing a stack key keep the highest, different keys add)
const ADDITIVE_GROUPS = new Set(["possession_atk", "wgb_item_atk"]);
const groupKey = (r: BuffRow, i: number) =>
  r.ns === "skill" && r.t === 235 ? `new_instance:${i}` // every 235 is its own instance
    : r.stat === "DMG_AMP" && (r.t === 236 || r.t === 221) ? "dmg_amp"
      : r.grp ?? `${r.stat}:${r.ns}:${r.t}`;
const stackKey = (r: BuffRow) => (r.ns === "ability" && r.p && r.p[3] ? `k${r.p[3]}` : null);

// ATK / damage-taken row -> total factor (or flat ATK)
function atkEffect(r: BuffRow): { factor: number; flat: number } {
  if (r.fl) return { factor: 1, flat: r.v };
  if (r.vk === "share") return { factor: 1, flat: 0 };
  const asTotal =
    (r.ns === "skill" && !SKILL_ADDITIVE_PCT.has(r.t)) || (r.ns === "ability" && ABILITY_MULTIPLIER_PCT.has(r.t));
  return { factor: asTotal ? r.v / 100 : 1 + r.v / 100, flat: 0 };
}
function fmtRowValue(r: BuffRow): string {
  if (r.stat === "DEF_DEBUFF" || r.stat === "MR_DEBUFF") return r.fl ? `-${r.v} flat` : `-${r.v}%`;
  if (r.stat === "PAD_REDUCTION") return r.ns === "skill" && r.t === 14 ? `set PAD to ${r.v}f` : `PAD -${r.v}%`;
  if (r.vk === "share") return `${r.v}% of buffer's ATK (not applied)`;
  const e = atkEffect(r);
  return r.fl ? `+${r.v} flat` : `x${Math.round(e.factor * 100) / 100}`;
}

// Combine rows into one factor per group: rows sharing an ability stack key
// keep the highest, then the group's selection rule decides (additive sums
// the percents, everything else keeps the highest).
function groupFactors(rows: BuffRow[], value: (r: BuffRow) => number): { key: string; f: number; rows: BuffRow[] }[] {
  const groups = new Map<string, BuffRow[]>();
  rows.forEach((r, i) => {
    const k = groupKey(r, i);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  });
  return [...groups.entries()].map(([key, list]) => {
    const byStack = new Map<string, BuffRow>();
    list.forEach((r, i) => {
      const k = stackKey(r) ?? `row${i}`;
      const cur = byStack.get(k);
      if (!cur || value(r) > value(cur)) byStack.set(k, r);
    });
    const kept = [...byStack.values()];
    const rule = ADDITIVE_GROUPS.has(key) ? "additive"
      : influenceSelectionRule(kept[0].ns === "skill" ? "skill" : "ability", kept[0].t);
    const f = rule === "additive"
      ? 1 + kept.reduce((a, r) => a + (value(r) - 1), 0)
      : Math.max(...kept.map(value));
    return { key, f, rows: rule === "additive" ? kept : [kept.find((r) => value(r) === f) ?? kept[0]] };
  });
}

// ---------------------------------------------------------------- buffers

interface BufferSel {
  id: number;
  tier: number; // index into classes
  slot: SlotKey;
  stage: number;
  deployed: boolean;
  skillOn: boolean;
  off: Record<string, boolean>;
}

interface BufEffect {
  key: string;
  legacyKey?: string; // position-based key used by links made before stable keys
  cat: Cat;
  label: string; // source text
  value: string;
  target: string;
  row?: BuffRow;
  grant?: OwnEffect; // granted ability, applied to the calculated unit
  needsDeploy: boolean;
  needsSkill: boolean;
  gate: string | null; // owner-side gate (raw)
  filter: string | null; // target filter (raw)
  toggle?: Control; // extra state the row needs (e.g. the unit is overhealed)
}

// ability 345 (ATK up for overhealed allies) needs the unit to be above max HP
const OVERHEALED: Control = { key: "overhealed", kind: "toggle", def: false, label: "Unit is overhealed (above max HP)" };

const SKILL_SLOT_RE = /^(base|class_evolved|awakened) skill(?: stage (\d+))?/;

function bufferSlotOk(s: string, bu: Unit, cl: UnitClass, b: BufferSel): { ok: boolean; skill: boolean } {
  // a token's rows (incl. the token's own skill) need the token deployed only
  if (s.startsWith("token ")) return { ok: true, skill: false };
  // an ability value boosted by one skill stage ("... + awakened skill stage 3 (name)")
  const tier = s.match(/ \+ (base|class_evolved|awakened) skill(?: stage (\d+))?/);
  const tierOk = !tier || (b.slot === tier[1] && b.stage === (tier[2] ? Number(tier[2]) - 1 : 0));
  if (s.startsWith("default ability")) return { ok: cl.cc < 2 && tierOk, skill: !!tier };
  if (s.startsWith("awakened ability")) return { ok: cl.cc >= 2 && tierOk, skill: !!tier };
  if (s.startsWith("class attribute (")) return { ok: s.startsWith(`class attribute (${cl.name})`) && tierOk, skill: !!tier };
  const m = s.match(SKILL_SLOT_RE);
  if (m) {
    const stage = m[2] ? Number(m[2]) - 1 : 0;
    return { ok: b.slot === m[1] && b.stage === stage, skill: true };
  }
  void bu;
  return { ok: false, skill: false };
}

function bufferEffects(
  b: BufferSel, bu: Unit, index: BuffRow[], configs: Record<string, AbilityInfluence[]> | null,
): BufEffect[] {
  const cl = bu.classes[Math.min(b.tier, bu.classes.length - 1)];
  if (!cl) return [];
  const out: BufEffect[] = [];
  const nextKey = keyer();
  index.forEach((r, i) => {
    if (r.u !== bu.id) return;
    const cat = catOf(r);
    if (!cat) return;
    const slot = bufferSlotOk(r.s, bu, cl, b);
    if (!slot.ok) return;
    out.push({
      key: nextKey([r.stat, r.ns, r.t, r.s, r.grp ?? "", r.x ?? "", r.ax ?? ""].join("|")), legacyKey: `row${i}`,
      cat, label: r.s, value: fmtRowValue(r), target: r.tgt ? String(r.tgt) : "",
      row: r, needsDeploy: !/\(sortie\)( \+ |$)/.test(r.s), needsSkill: slot.skill,
      gate: r.ax ?? null, filter: r.x ?? null,
      toggle: r.ns === "ability" && r.t === 345 ? OVERHEALED : undefined,
    });
  });
  // ability 189 grants: class attribute + the tier's ability + the skill's linked rows
  const ab = cl.cc >= 2 ? bu.abilities?.awakened : bu.abilities?.default;
  const sk = b.slot === "none" ? null : (bu.skills as Record<string, UnitSkill | null | undefined>)[b.slot];
  const st = sk?.stages?.[b.stage];
  const sources: { src: string; r: AbilityInfluence; skill: boolean }[] = [
    ...(cl.class_ability_influences || []).map((r) => ({ src: `class attribute (${cl.name})`, r, skill: false })),
    ...((ab?.influences || []) as AbilityInfluence[]).map((r) => ({ src: cl.cc >= 2 ? "awakened ability" : "default ability", r, skill: false })),
    ...((st?.linked_ability_influences || []) as AbilityInfluence[]).map((r) => ({ src: `${b.slot} skill`, r, skill: true })),
  ];
  sources.forEach(({ src, r, skill }, gi) => {
    if (r.influence_type !== 189) return;
    const grantBase = [src, r.invoke, r.params?.[0], r.command ?? "", r.activate_command ?? ""].join("|");
    const granted = configs?.[String(r.params?.[0])] ?? [];
    granted.forEach((g, j) => {
      const p = (g.params || []) as number[];
      const exprs = [g.command, g.activate_command].filter((x): x is string => !isAlways(x));
      const cond = [humanize(g.command), humanize(g.activate_command)].filter((x) => x && x !== "1").join(" AND ") || "always";
      let eff: OwnEffect | null = null;
      if (g.influence_type === 1) {
        eff = { key: `g${gi}-${j}`, src: `granted by ${gameName(bu.name_en, bu.name)}`, type: 1, label: "Damage modifier on hit",
          cond, exprs, kind: "dmg", value: p[0] ?? 100, chance: p[1] ?? 100 };
      } else if (g.influence_type === 18) {
        eff = { key: `g${gi}-${j}`, src: `granted by ${gameName(bu.name_en, bu.name)}`, type: 18, label: "Attack again without PAD (chance)",
          cond, exprs, kind: "pad_zero", value: p[0] ?? 0 };
      } else if (g.influence_type === 22) {
        eff = { key: `g${gi}-${j}`, src: `granted by ${gameName(bu.name_en, bu.name)}`, type: 22, label: "True damage chance",
          cond, exprs, kind: "true_chance", value: p[0] ?? 0 };
      }
      if (!eff) return;
      out.push({
        key: nextKey(`grant|${grantBase}|${j}|${g.influence_type}`), legacyKey: `grant${gi}-${j}`, cat: "GRANT", label: `${src} (${r.invoke}) grants ability ${g.influence_type}`,
        value: eff.kind === "dmg" ? `x${eff.value / 100}${eff.chance! < 100 ? ` (${eff.chance}% chance)` : ""}`
          : eff.kind === "pad_zero" ? `${eff.value}% no-PAD chance` : `${eff.value}% true damage`,
        target: [humanize(r.command), cond !== "always" ? `when ${cond}` : ""].filter(Boolean).join(" · ") || "all",
        grant: eff, needsDeploy: r.invoke !== "sortie", needsSkill: skill,
        gate: r.activate_command && !isAlways(r.activate_command) ? r.activate_command : null,
        filter: r.command && !isAlways(r.command) ? r.command : null,
      });
    });
  });
  return out;
}

// ---------------------------------------------------------------- possession / War God Blessing

// one owned thing the player switches on: a 【所持効果】 carrier (its
// 1st-barrack rows) or a War God Blessing item (its AbilityConfig rows)
interface ExtraRow { t: number; p: number[]; exprs: string[]; cond: string; sch?: string[] }
interface ExtraItem { key: string; kind: "possession" | "blessing"; owner?: number; title: string; rows: ExtraRow[] }

// rows the calc uses: possession 13 = ATK +p1%; blessing 223 ATK +p1%,
// 226 damage x p1/100 on hit, 229 true-damage chance p1%, 231 / 288 enemy
// DEF / MR -p1%, 289 enemy damage taken x p1/100 (extend names the damage
// types), 291 PAD -p1% while the skill is active, 310 PAD -p1%
const POSSESSION_TYPES = new Set([13]);
const BLESSING_TYPES = new Set([223, 226, 229, 231, 288, 289, 291, 310]);
const SCHOOLS = ["物理", "魔法", "貫通"];

// a stray ";" before ")" / "&&" / "||" inside some conditions
const cleanExpr = (x?: string | null) => (x || "").replace(/;\s*(?=\)|&&|\|\|)/g, "");

// conditions: command && activate_command && no_change_condition (blessing
// rows keep their unit filter, e.g. IsRace("人間"), in no_change_condition)
function extraRow(r: AbilityInfluence): ExtraRow {
  const raw = [r.command, r.activate_command, r.no_change_condition].filter((x): x is string => !isAlways(x));
  const exprs = [...new Set(raw)].map(cleanExpr);
  const cond = [...new Set(raw)].map((x) => humanize(x)).filter((x) => x && x !== "1").join(" AND ") || "always";
  const ext = (r.extend || {}) as Record<string, unknown>;
  const sch = SCHOOLS.filter((k) => ext[k]);
  return { t: r.influence_type ?? 0, p: ((r.params || []) as (number | null)[]).map((x) => Number(x ?? 0)), exprs, cond,
    sch: r.influence_type === 289 && sch.length ? sch : undefined };
}

function extraItems(pos: PossessionBuffs | null, wgb: WarGodBlessings | null, nameOf: (id: number) => string): ExtraItem[] {
  const out = new Map<string, ExtraItem>();
  (pos?.rows || []).forEach((r) => {
    if (!POSSESSION_TYPES.has(r.influence_type ?? 0)) return;
    const key = `p${r.u}`;
    const it = out.get(key) ?? { key, kind: "possession" as const, owner: r.u, title: nameOf(r.u), rows: [] };
    it.rows.push(extraRow(r));
    out.set(key, it);
  });
  (wgb?.rows || []).forEach((r) => {
    if (!BLESSING_TYPES.has(r.influence_type ?? 0)) return;
    const key = `b${r.item}`;
    const it = out.get(key) ?? { key, kind: "blessing" as const, title: wgb?.items[r.item] ?? r.item, rows: [] };
    it.rows.push(extraRow(r));
    out.set(key, it);
  });
  return [...out.values()];
}

function extraValue(x: ExtraRow): string {
  const v = x.p[0] ?? 0;
  switch (x.t) {
    case 13: case 223: return `ATK +${v}%`;
    case 226: return `x${v / 100} on hit`;
    case 229: return `${v}% true damage`;
    case 231: return `enemy DEF -${v}%`;
    case 288: return `enemy MR -${v}%`;
    case 289: return `damage taken x${v / 100}${x.sch ? ` (${x.sch.join("/")})` : ""}`;
    case 291: return `PAD -${v}% during skill`;
    case 310: return `PAD -${v}%`;
  }
  return `ability ${x.t}`;
}

// a buffer row switched off, by its stable key or (old links) its position
const isOff = (b: BufferSel, e: BufEffect) => !!(b.off[e.key] || (e.legacyKey && b.off[e.legacyKey]));

// ---------------------------------------------------------------- page

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString();
const fx = (n: number) => `x${Math.round(n * 1000) / 1000}`;

function NumInput({ label, value, set, max }: { label: string; value: number; set: (v: number) => void; max?: number }) {
  return (
    <label className="cg-ctl">{label}
      <input type="number" min={0} max={max} value={value} onChange={(e) => set(Number(e.target.value) || 0)} />
    </label>
  );
}

function Sel<T extends string>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string][] }) {
  return (
    <label className="cg-ctl">{label}
      <select value={value} onChange={(e) => set(e.target.value as T)}>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function UnitSearch({ placeholder, onPick, exclude }: { placeholder: string; onPick: (id: number) => void; exclude?: Set<number> }) {
  const { units } = useUnits();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (units ?? [])
      .filter((x) => !(x as { npc?: boolean }).npc && !exclude?.has(x.id))
      .filter((x) => !q || (x.name_en ?? "").toLowerCase().includes(q) || (x.name ?? "").includes(query.trim()) || String(x.id) === q)
      .slice(0, 60);
  }, [units, query, exclude]);
  return (
    <div className="cg-search">
      <input ref={inputRef} placeholder={placeholder} value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => { if (document.activeElement !== inputRef.current) setOpen(false); }, 150)}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }} />
      {open && matches.length > 0 && (
        <div className="cg-search-drop">
          {matches.map((x) => (
            <button key={x.id} onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onPick(x.id); setQuery(""); setOpen(false); }}>
              <img src={unitImageUrl("icon", x.id)} alt="" loading="lazy" />
              <span>{gameName(x.name_en, x.name)} <span className="muted">#{x.id}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function skillOptions(u: Unit): [SlotKey, string][] {
  const sk = u.skills as Record<string, UnitSkill | null | undefined>;
  return [["none", SLOT_LABEL.none] as [SlotKey, string]].concat(
    (["base", "class_evolved", "awakened"] as const).filter((k) => sk[k])
      .map((k) => [k, `${SLOT_LABEL[k]} — ${gameName(sk[k]?.name_en, sk[k]?.name)}`] as [SlotKey, string]));
}

// ---------------------------------------------------------------- share links

// the whole page setup, carried in the ?s= parameter of a shared link
interface ShareState {
  u?: number; c?: number; l?: "max" | "1"; sl?: SlotKey; st?: number; a?: boolean; iv?: string;
  e?: [number, number, number];
  pm?: "expected" | "always" | "never"; fp?: number; cb?: Combine; dc?: "highest" | "multiply";
  v?: Record<string, number | boolean>; oo?: Record<string, boolean>; oc?: Record<string, number>;
  b?: BufferSel[]; co?: Record<string, boolean>; sb?: boolean;
  x?: string[]; // possession carriers / War God Blessing items switched on
}

// ?s= links (plain JSON ShareState, base64url)
function decodeShareV1(code: string): ShareState | null {
  try {
    return JSON.parse(new TextDecoder().decode(base64url.decode(code))) as ShareState;
  } catch {
    return null;
  }
}

// ?z= links: a positional array (codes instead of words, defaults left out),
// deflate-raw compressed, base64url
const SLOTS: SlotKey[] = ["none", "base", "class_evolved", "awakened"];
const PROCS = ["expected", "always", "never"] as const;
const CAT_KEYS: Cat[] = ["SORTIE", "ATK", "DEF_DEBUFF", "MR_DEBUFF", "DMG_AMP", "PAD", "GRANT"];

type Compact = [
  number,                               // 0 format version (2)
  number | null,                        // 1 unit id
  number,                               // 2 class index
  number,                               // 3 level: 0 max, 1 lv1
  number,                               // 4 skill slot index
  number,                               // 5 stage index
  number,                               // 6 flags: 1 affection, 2 self-buff, 4 add-percents, 8 multiply dmg mods
  string,                               // 7 interval override ("" = none)
  [number, number, number],             // 8 enemy HP / DEF / MR
  number,                               // 9 proc mode index
  number,                               // 10 damage floor %
  Record<string, number | boolean>,     // 11 condition values
  string[],                             // 12 own effects switched off
  Record<string, number>,               // 13 own effect counts
  (number | string)[][],                // 14 buffers: [id, tier, slot, stage, flags(1 deployed, 2 skill), ...off row keys]
  number,                               // 15 categories switched off (bit per CAT_KEYS index)
  string[]?,                            // 16 possession / blessing items switched on
];

function toCompact(st: ShareState): Compact {
  return [
    2, st.u ?? null, st.c ?? 0, st.l === "1" ? 1 : 0, SLOTS.indexOf(st.sl ?? "none"), st.st ?? 0,
    (st.a !== false ? 1 : 0) | (st.sb !== false ? 2 : 0) | (st.cb === "add" ? 4 : 0) | (st.dc === "multiply" ? 8 : 0),
    st.iv ?? "", st.e ?? [0, 0, 0], PROCS.indexOf(st.pm ?? "expected"), st.fp ?? 10,
    st.v ?? {}, Object.keys(st.oo ?? {}).filter((k) => st.oo![k]), st.oc ?? {},
    (st.b ?? []).map((b) => [b.id, b.tier, SLOTS.indexOf(b.slot), b.stage,
      (b.deployed ? 1 : 0) | (b.skillOn ? 2 : 0), ...Object.keys(b.off).filter((k) => b.off[k])]),
    CAT_KEYS.reduce((m, k, i) => (st.co && st.co[k] === false ? m | (1 << i) : m), 0),
    st.x ?? [],
  ];
}

function fromCompact(c: Compact): ShareState {
  const off = (k: number | string) => (typeof k === "number" ? `row${k}` : k);
  return {
    u: c[1] ?? undefined, c: c[2], l: c[3] ? "1" : "max", sl: SLOTS[c[4]] ?? "none", st: c[5],
    a: !!(c[6] & 1), sb: !!(c[6] & 2), cb: c[6] & 4 ? "add" : "multiply", dc: c[6] & 8 ? "multiply" : "highest",
    iv: c[7] || undefined, e: c[8], pm: PROCS[c[9]] ?? "expected", fp: c[10],
    v: c[11], oo: Object.fromEntries(c[12].map((k) => [k, true])), oc: c[13],
    b: c[14].map(([id, tier, sl, stage, flags, ...offs]) => ({
      id: Number(id), tier: Number(tier), slot: SLOTS[Number(sl)] ?? "none", stage: Number(stage),
      deployed: !!(Number(flags) & 1), skillOn: !!(Number(flags) & 2),
      off: Object.fromEntries(offs.map((k) => [off(k), true])),
    })),
    co: Object.fromEntries(CAT_KEYS.map((k, i) => [k, !(c[15] & (1 << i))])),
    x: c[16] ?? [],
  };
}

const encodeShare = (st: ShareState) => packJson(toCompact(st));

async function decodeShare(code: string): Promise<ShareState | null> {
  try {
    const c = await unpackJson<Compact>(code);
    return c[0] === 2 ? fromCompact(c) : null;
  } catch {
    return null;
  }
}

export default function Dps() {
  const L = useL();
  const CAT_JA: Record<string, string> = {
    SORTIE: "出撃・配置の攻撃力", ATK: "その他の攻撃力バフ", DEF_DEBUFF: "敵の防御力低下", MR_DEBUFF: "敵の魔法耐性低下",
    DMG_AMP: "敵の被ダメージ増加", PAD: "攻撃後の待ち時間", GRANT: "付与アビリティ",
  };
  const catLabel = (k: string, en: string) => L(en, CAT_JA[k] ?? en);
  const SLOT_JA: Record<string, string> = { "No skill": "スキルなし", "Normal skill": "通常スキル", "Class-change skill": "クラスチェンジスキル", "Awakened skill": "覚醒スキル" };
  const slotTitle = (t: string) => L(t, SLOT_JA[t] ?? t);
  useExprNames();
  const [buffIndex, setBuffIndex] = useState<BuffRow[] | null>(null);
  useEffect(() => {
    loadJSONFile<BuffRow[]>("buff_index").then(setBuffIndex).catch(() => setBuffIndex([]));
  }, []);
  const configs = useAbilityConfigs();

  // unit
  const [unitId, setUnitId] = useState<number | null>(null);
  const { unit } = useUnitDetail(unitId ?? 0);
  const u: Unit | null = unitId != null ? unit : null;
  const [clsIdx, setClsIdx] = useState(0);
  const [level, setLevel] = useState<"max" | "1">("max");
  const [slot, setSlot] = useState<SlotKey>("none");
  const [stageIdx, setStageIdx] = useState(0);
  const [useAff, setUseAff] = useState(true);
  const [intervalOverride, setIntervalOverride] = useState("");

  // enemy
  const [eHp, setEHp] = useState(0);
  const [eDef, setEDef] = useState(0);
  const [eMr, setEMr] = useState(0);

  // model controls (not decoded)
  const [procMode, setProcMode] = useState<"expected" | "always" | "never">("expected");
  const [floorPct, setFloorPct] = useState(10);
  const [combine, setCombine] = useState<Combine>("multiply");
  const [dmgCombine, setDmgCombine] = useState<"highest" | "multiply">("highest");

  // condition controls, shared by every effect that uses them
  const [vals, setVals] = useState<Record<string, number | boolean>>({});
  const [ownOff, setOwnOff] = useState<Record<string, boolean>>({});
  const [ownCount, setOwnCount] = useState<Record<string, number>>({});

  // buffers
  const [buffers, setBuffers] = useState<BufferSel[]>([]);
  const [bufUnits, setBufUnits] = useState<Record<number, Unit>>({});
  const [catOn, setCatOn] = useState<Record<Cat, boolean>>(
    { SORTIE: true, ATK: true, DEF_DEBUFF: true, MR_DEBUFF: true, DMG_AMP: true, PAD: true, GRANT: true });
  const [selfBuff, setSelfBuff] = useState(true);
  const [showAll, setShowAll] = useState(false);

  // possession carriers / War God Blessing items the player has
  const possession = usePossessionBuffs();
  const blessings = useWarGodBlessings();
  const { units: unitList } = useUnits();
  // explicit choices; a possession carrier left unset follows the /collection
  // owned list (off for blessings, and for everything on a shared link)
  const [extraOn, setExtraOn] = useState<Record<string, boolean>>({});
  const [extraFromLink, setExtraFromLink] = useState(false);
  // which of the two lists is expanded (null = open when something is ticked)
  const [extraOpen, setExtraOpen] = useState<Record<string, boolean>>({});
  const owned = useUiStore((s) => s.collectionOwned);
  const ownedSet = useMemo(() => new Set(owned), [owned]);
  const isExtraOn = (it: ExtraItem) => extraOn[it.key]
    ?? (!extraFromLink && it.kind === "possession" && it.owner != null && ownedSet.has(it.owner));
  const extras = useMemo(() => {
    const names = new Map((unitList ?? []).map((x) => [x.id, gameName(x.name_en, x.name)]));
    return extraItems(possession, blessings, (id) => names.get(id) ?? `#${id}`);
  }, [possession, blessings, unitList]);

  // a shared link: apply everything now except the unit-dependent choices,
  // which wait for the unit (and its class list) to load
  const [params, setParams] = useSearchParams();
  const restore = useRef<ShareState | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const z = params.get("z");
    const s1 = params.get("s");
    (z ? decodeShare(z) : Promise.resolve(s1 ? decodeShareV1(s1) : null)).then((st) => {
    if (!st) return;
    restore.current = st;
    if (st.u != null) setUnitId(st.u);
    if (st.l) setLevel(st.l);
    if (st.a != null) setUseAff(st.a);
    if (st.e) { setEHp(st.e[0]); setEDef(st.e[1]); setEMr(st.e[2]); }
    if (st.pm) setProcMode(st.pm);
    if (st.fp != null) setFloorPct(st.fp);
    if (st.cb) setCombine(st.cb);
    if (st.dc) setDmgCombine(st.dc);
    if (st.v) setVals(st.v);
    if (st.b) setBuffers(st.b);
    if (st.co) setCatOn((cur) => ({ ...cur, ...st.co }));
    if (st.sb != null) setSelfBuff(st.sb);
    if (st.x) { setExtraOn(Object.fromEntries(st.x.map((k) => [k, true]))); setExtraFromLink(true); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    buffers.forEach((b) => {
      if (bufUnits[b.id]) return;
      loadJSONFile<Unit>(`unit/${b.id}`).then((x) => setBufUnits((cur) => ({ ...cur, [b.id]: x }))).catch(() => undefined);
    });
  }, [buffers, bufUnits]);

  const classes = u?.classes ?? [];
  const cl: UnitClass | undefined = classes[Math.min(clsIdx, Math.max(classes.length - 1, 0))];

  useEffect(() => {
    const r = restore.current && restore.current.u === unitId ? restore.current : null;
    setSlot(r?.sl ?? "none");
    setStageIdx(r?.st ?? 0);
    setIntervalOverride(r?.iv ?? "");
    setOwnOff(r?.oo ?? {});
    setOwnCount(r?.oc ?? {});
  }, [unitId]);
  useEffect(() => {
    if (!classes.length) return;
    const r = restore.current && restore.current.u === u?.id ? restore.current : null;
    setClsIdx(r?.c != null ? Math.min(r.c, classes.length - 1) : classes.length - 1);
    if (r) restore.current = null;
  }, [u?.id, classes.length]);

  const shareLink = () => {
    const st: ShareState = {
      u: unitId ?? undefined, c: clsIdx, l: level, sl: slot, st: stageIdx, a: useAff,
      iv: intervalOverride || undefined, e: [eHp, eDef, eMr],
      pm: procMode, fp: floorPct, cb: combine, dc: dmgCombine,
      v: vals, oo: ownOff, oc: ownCount, b: buffers, co: catOn, sb: selfBuff,
      x: extras.filter(isExtraOn).map((it) => it.key),
    };
    encodeShare(st).then((code) => {
      setParams({ z: code }, { replace: true });
      const url = `${window.location.origin}/dps?z=${code}`;
      const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
      copyText(url).then(done);
    });
  };

  const skills = (u?.skills ?? {}) as Partial<Record<Exclude<SlotKey, "none">, UnitSkill | null>>;
  const skill = slot === "none" ? null : skills[slot] ?? null;
  const stages = skill?.stages ?? [];
  const stage = stages[Math.min(stageIdx, Math.max(stages.length - 1, 0))];
  const tFacts = u && cl ? targetFacts(u, cl) : undefined;

  const ownCtx = (withSkill: boolean, values?: Record<string, number | boolean>): EvalCtx => ({
    skillActive: withSkill && !!stage,
    skillId: withSkill ? stage?.id ?? null : null,
    classChange: cl?.cc ?? 0,
    target: tFacts,
    ownerId: u?.id,
    values,
  });
  const own = u && cl ? ownEffects(u, cl) : [];

  // one possession / blessing row on the calculated unit (values absent =
  // conditions unknown -> null); 291 only works while the skill is active
  const extraState = (it: ExtraItem, x: ExtraRow, withSkill: boolean, values?: Record<string, number | boolean>): Tri => {
    if (x.t === 291 && !withSkill) return false;
    const base: EvalCtx = { ...ownCtx(withSkill, values), possession: true, ownerId: it.owner };
    // a blessing's CheckUnitInBattleSomeMatch("Expression=...") class gate
    // reaches only units that match it themselves (Vampire Hunter's night
    // works for Vampire Hunters, not for every unit beside one)
    const ctx: EvalCtx = { ...base, fns: { CheckUnitInBattleSomeMatch: (args) =>
      evaluate(String(args[0] ?? "").replace(/^\s*Expression=/, ""), base) } };
    return x.exprs.reduce<Tri>((acc, e) => both(acc, evaluate(e, ctx)), true);
  };
  // ticked possession carriers whose every applying row loses its stack key
  // (influence + _Param4) to a higher ticked row: Black over Platinum
  const overriddenBy = (() => {
    const best = new Map<string, { v: number; it: ExtraItem }>();
    const live: { it: ExtraItem; k: string; v: number }[] = [];
    extras.forEach((it) => {
      if (it.kind !== "possession" || !isExtraOn(it)) return;
      it.rows.forEach((x) => {
        if (extraState(it, x, !!stage, vals) !== true) return;
        const k = `${x.t}:${x.p[3] ?? 0}`;
        const v = x.p[0] ?? 0;
        live.push({ it, k, v });
        const cur = best.get(k);
        if (!cur || v > cur.v) best.set(k, { v, it });
      });
    });
    const out = new Map<string, string>();
    extras.forEach((it) => {
      const mine = live.filter((l) => l.it === it);
      if (!mine.length) return;
      const winners = mine.map((l) => best.get(l.k)!.it).filter((w) => w !== it);
      if (winners.length === mine.length) out.set(it.key, [...new Set(winners.map((w) => w.title))].join(", "));
    });
    return out;
  })();
  const itemState = (it: ExtraItem, values?: Record<string, number | boolean>): Tri => {
    const st = it.rows.map((x) => extraState(it, x, x.t === 291 || !!stage, values));
    return st.includes(true) ? true : st.every((v) => v === false) ? false : null;
  };

  // buffer list incl. the calculated unit itself (its own buffs on itself)
  const allBuffers = (withSkill: boolean): { b: BufferSel; bu: Unit; self: boolean }[] => {
    const list = buffers.filter((b) => bufUnits[b.id]).map((b) => ({ b, bu: bufUnits[b.id], self: false }));
    if (selfBuff && u) {
      list.unshift({
        b: { id: u.id, tier: clsIdx, slot: withSkill ? slot : "none", stage: stageIdx, deployed: true, skillOn: withSkill && !!stage, off: {} },
        bu: u, self: true,
      });
    }
    return list;
  };

  // is one buffer effect live for the calculated unit? (values absent =
  // conditions unknown -> null)
  const effectState = (e: BufEffect, b: BufferSel, bu: Unit, values?: Record<string, number | boolean>): Tri => {
    if (e.needsDeploy && !b.deployed) return false;
    if (e.needsSkill && !b.skillOn) return false;
    const extra: Tri = e.toggle ? (values ? !!(values[e.toggle.key] ?? e.toggle.def) : null) : true;
    if (extra === false) return false;
    const bcl = bu.classes[Math.min(b.tier, bu.classes.length - 1)];
    const sk = b.slot === "none" ? null : (bu.skills as Record<string, UnitSkill | null | undefined>)[b.slot];
    const gate = e.gate ? evaluate(e.gate, {
      skillActive: b.skillOn, skillId: sk?.stages?.[b.stage]?.id ?? null, classChange: bcl?.cc ?? 0,
      target: targetFacts(bu, bcl), ownerId: bu.id, values,
    }) : true;
    const enemy = e.row ? enemySide(e.row) : false;
    const reach = e.filter ? evaluate(e.filter, {
      skillActive: false, skillId: null, classChange: cl?.cc ?? 0,
      target: enemy ? undefined : tFacts, ownerId: bu.id, targetIsEnemy: enemy, values,
    }) : true;
    return both(both(gate, reach), extra);
  };

  // every condition control the setup needs, deduplicated by key
  const controls = (() => {
    const seen = new Map<string, Control>();
    const add = (cs: Control[]) => cs.forEach((c) => { if (!seen.has(c.key)) seen.set(c.key, c); });
    own.forEach((e) => e.exprs.forEach((x) => add(controlsOf(x))));
    (stage?.influences || []).forEach((r) => add(controlsOf(r.activate_if)));
    if (buffIndex) {
      allBuffers(true).forEach(({ b, bu }) => {
        bufferEffects(b, bu, buffIndex, configs).forEach((e) => {
          if (isOff(b, e) || !catOn[e.cat]) return;
          if (effectState(e, b, bu) === false) return;
          if (e.toggle) add([e.toggle]);
          add(controlsOf(e.gate));
          add(controlsOf(e.filter));
          e.grant?.exprs.forEach((x) => add(controlsOf(x)));
        });
      });
    }
    extras.forEach((it) => {
      if (isExtraOn(it)) {
        it.rows.forEach((x) => x.exprs.forEach((e) =>
          add(controlsOf(e).filter((c) => !c.key.startsWith("CheckUnitInBattleSomeMatch(")))));
      }
    });
    return [...seen.values()];
  })();
  const valueOf = (c: Control) => vals[c.key] ?? c.def;

  // ------------------------------------------------------------ computation

  const calc = (withSkill: boolean) => {
    if (!u || !cl) return null;
    const ctx = ownCtx(withSkill, vals);
    const steps: { label: string; value: string; note?: string; em?: boolean }[] = [];
    const stats = cl.stats || [];
    const st = level === "1" ? stats[0] : stats[stats.length - 1];
    if (!st) return null;
    const mod = atkModPct(u, cl);
    const baseAtk = mod != null ? Math.floor((st.atk * mod) / 100) : st.atk;
    steps.push({ label: `Lv${st.level} ATK`, value: String(baseAtk), note: mod != null ? `${st.atk} x ATK mod ${mod}%` : undefined });
    let atk = baseAtk;
    if (useAff) {
      const raw = affectionAtk(u, cl);
      const aff = mod != null ? Math.floor((raw * mod) / 100) : raw;
      if (aff) { atk += aff; steps.push({ label: "Affection ATK", value: `+${aff}` }); }
    }

    // live buffer rows + grants
    const live: BuffRow[] = [];
    const ownRows = new Set<BuffRow>();
    const grants: OwnEffect[] = [];
    if (buffIndex) {
      allBuffers(withSkill).forEach(({ b, bu, self }) => {
        bufferEffects(b, bu, buffIndex, configs).forEach((e) => {
          if (isOff(b, e) || !catOn[e.cat]) return;
          if (effectState(e, b, bu, vals) !== true) return;
          if (e.row) { live.push(e.row); if (self) ownRows.add(e.row); }
          if (e.grant) grants.push(e.grant);
        });
      });
    }
    // switched-on possession carriers / blessing items
    const extraDmg: { label: string; f: number }[] = [];
    let extraTrue = 0;
    extras.forEach((it) => {
      if (!isExtraOn(it)) return;
      it.rows.forEach((x) => {
        if (extraState(it, x, withSkill, vals) !== true) return;
        const v = x.p[0] ?? 0;
        const name = it.kind === "possession" ? `${it.title} (possession)` : `${it.title} (War God Blessing)`;
        if (x.t === 226) { extraDmg.push({ label: `${name}: x${v / 100} on hit`, f: v / 100 }); return; }
        if (x.t === 229) { extraTrue += v; return; }
        const stat = x.t === 13 || x.t === 223 ? "ATK" : x.t === 231 ? "DEF_DEBUFF" : x.t === 288 ? "MR_DEBUFF"
          : x.t === 289 ? "DMG_AMP" : "PAD_REDUCTION";
        const row: BuffRow & { sch?: string[] } = {
          u: it.owner ?? 0, n: name, stat, ns: "ability", t: x.t, v, p: x.p, s: extraValue(x),
          grp: x.t === 13 ? "possession_atk" : x.t === 223 ? "wgb_item_atk" : undefined, sch: x.sch,
        };
        live.push(row);
      });
    });
    const rowsOf = (...cats: Cat[]) => live.filter((r) => cats.includes(catOf(r)!));

    const factors: { label: string; f: number }[] = [];
    let flat = 0;
    const facts = withSkill ? skillFacts(stage, ctx) : null;
    if (facts && facts.atkMul !== 1) factors.push({ label: "Skill self ATK", f: facts.atkMul });

    const dmgMods: { label: string; f: number }[] = [];
    let trueChance = 0;
    let padZero = 0;
    const effectsOn = [...own.filter((e) => !ownOff[e.key]), ...grants];
    // conditional ATK rows of one ability type replace each other: of the
    // rows whose condition holds, only the highest applies (Ovie's HP tiers)
    const bestPct = new Map<number, OwnEffect>();
    for (const e of effectsOn) {
      const ok = e.exprs.reduce<Tri>((acc, x) => both(acc, evaluate(x, ctx)), true);
      if (ok !== true) continue;
      if (e.kind === "atk_pct") {
        const cur = bestPct.get(e.type);
        if (!cur || e.value > cur.value) bestPct.set(e.type, e);
      } else if (e.kind === "count") {
        const n = ownCount[e.key] ?? 0;
        let v = e.value * n;
        if (e.cap != null) v = Math.min(v, e.cap);
        if (v) factors.push({ label: `Ability ${e.type} (${n} ${e.countLabel})`, f: 1 + v / 100 });
      } else if (e.kind === "pad_zero") {
        padZero = Math.max(padZero, e.value); // several sources: the highest chance
      } else if (e.kind === "true_chance") {
        trueChance = Math.min(100, trueChance + e.value);
      } else {
        const ch = (e.chance ?? 100) / 100;
        const full = e.value / 100;
        const f = ch >= 1 || procMode === "always" ? full : procMode === "never" ? 1 : 1 + (full - 1) * ch;
        dmgMods.push({ label: `${e.src.startsWith("granted") ? e.src : "Ability 1"} (${plainConditionText(e.cond)}${ch < 1 ? `, ${e.chance}% chance` : ""})`, f });
      }
    }

    dmgMods.push(...extraDmg);
    trueChance = Math.min(100, trueChance + extraTrue);
    for (const e of bestPct.values()) {
      factors.push({ label: `Ability ${e.type} (${plainConditionText(e.cond)})`, f: 1 + e.value / 100 });
    }

    // ATK buffs
    const atkRows = rowsOf("SORTIE", "ATK");
    flat += atkRows.filter((r) => r.fl).reduce((a, r) => a + r.v, 0);
    for (const g of groupFactors(atkRows.filter((r) => !r.fl), (r) => atkEffect(r).factor)) {
      if (g.f !== 1) factors.push({ label: g.rows.map((r) => `${r.n} — ${r.s}`).join(" + "), f: g.f });
    }

    let mult = 1;
    if (combine === "multiply") factors.forEach((x) => (mult *= x.f));
    else mult = 1 + factors.reduce((a, x) => a + (x.f - 1), 0);
    factors.forEach((x) => steps.push({ label: x.label, value: fx(x.f) }));
    if (factors.length > 1) steps.push({ label: `Combined (${combine})`, value: fx(mult) });
    let atkFinal = Math.floor(atk * mult);
    if (flat) { atkFinal += flat; steps.push({ label: "Flat ATK buffs", value: `+${flat}` }); }
    steps.push({ label: "Effective ATK", value: String(atkFinal), em: true });

    let dmgMod = 1;
    if (dmgMods.length) {
      if (dmgCombine === "multiply") {
        dmgMods.forEach((d) => { dmgMod *= d.f; steps.push({ label: d.label, value: fx(d.f) }); });
      } else {
        const best = dmgMods.reduce((a, d) => (d.f > a.f ? d : a));
        dmgMod = best.f;
        steps.push({ label: best.label, value: fx(best.f), note: dmgMods.length > 1 ? `highest of ${dmgMods.length}` : undefined });
      }
    }
    const atkHit = atkFinal * dmgMod;

    // enemy side
    const reduce = (c: Cat, base: number) => {
      const rows = rowsOf(c);
      const flatOff = rows.filter((r) => r.fl).reduce((a, r) => a + r.v, 0);
      const gs = groupFactors(rows.filter((r) => !r.fl), (r) => r.v);
      const pct = combine === "multiply"
        ? gs.reduce((a, g) => a * (1 - g.f / 100), 1)
        : Math.max(0, 1 - gs.reduce((a, g) => a + g.f, 0) / 100);
      return Math.max(0, base * pct - flatOff);
    };
    const def = reduce("DEF_DEBUFF", eDef);
    const mr = reduce("MR_DEBUFF", eMr);
    // damage type of each shot: a skill's attack-type switch covers every
    // shot; otherwise each ability-210 shot uses its own 属性, else the class's
    const pattern = shotPattern(u, cl, ctx);
    const baseAttr = String(cl.attack_attribute ?? "physical");
    const shotAttrs = facts?.attr ? [facts.attr]
      : pattern?.attrs.length ? pattern.attrs.map((a) => a || baseAttr) : [baseAttr];
    const mixed = new Set(shotAttrs).size > 1;
    const school: Record<string, string> = { physical: "物理", magical: "魔法", "fixed damage": "貫通" };
    const shown = new Set<string>();
    const hitOf = (attr: string): number => {
      const first = !shown.has(attr);
      shown.add(attr);
      const push = (x: { label: string; value: string; note?: string; em?: boolean }) => { if (first) steps.push(x); };
      let normal: number;
      if (attr === "physical") {
        if (def !== eDef) push({ label: "Enemy DEF after debuffs", value: fmt(def), note: `from ${eDef}` });
        normal = Math.max(atkHit - def, atkHit * (floorPct / 100));
        push({ label: "Physical hit", value: fmt(normal), note: `max(ATK - DEF, ATK x ${floorPct}%)`, em: true });
      } else if (attr === "magical") {
        if (mr !== eMr) push({ label: "Enemy MR after debuffs", value: fmt(mr), note: `from ${eMr}` });
        normal = atkHit * (1 - Math.min(mr, 100) / 100);
        push({ label: "Magic hit", value: fmt(normal), note: "ATK x (1 - MR%)", em: true });
      } else if (attr === "fixed damage") {
        normal = atkHit;
        push({ label: "True-damage hit", value: fmt(normal), note: "ignores DEF and MR", em: true });
      } else {
        normal = 0;
        push({ label: `Attribute "${attr}"`, value: "0", note: "does not deal damage" });
      }
      let v = normal;
      if (trueChance > 0 && normal > 0 && attr !== "fixed damage") {
        const c = procMode === "always" ? 1 : procMode === "never" ? 0 : trueChance / 100;
        v = normal * (1 - c) + atkHit * c;
        push({ label: `True damage chance ${trueChance}%`, value: fmt(v), note: procMode === "expected" ? "expected value" : procMode });
      }
      // a damage-taken row naming damage types applies to those types only
      const ampRows = rowsOf("DMG_AMP").filter((r) => {
        const sch = (r as BuffRow & { sch?: string[] }).sch;
        return !sch || sch.includes(school[attr]);
      });
      const amp = groupFactors(ampRows, (r) => atkEffect(r).factor).reduce((a, g) => a * g.f, 1);
      if (amp !== 1) { v *= amp; push({ label: "Enemy damage taken", value: fx(amp), note: mixed ? attr : undefined }); }
      return v;
    };
    const perShot = shotAttrs.map(hitOf);
    const perHit = perShot.reduce((a, x) => a + x, 0) / perShot.length;
    if (mixed) {
      steps.push({ label: "Average per hit", value: fmt(perHit), em: true,
        note: `shots: ${shotAttrs.map((a) => school[a] ?? a).join(", ")} (ability 210)` });
    }

    // PAD
    let hits = facts?.hits ?? 1;
    let targets = facts?.targets ?? cl.max_target ?? 1;
    let hitsNote: string | undefined;
    // ability 210 shots: without a skill attack count they are the hits per
    // attack (Tellur: 3 shots). With one, the skill count is shots per target
    // and only the non-empty missiles deal damage (Silky: 15 shots per
    // target, 9 damaging); targets are unchanged
    if (pattern && facts?.hits) {
      if (pattern.damaging < pattern.shots) {
        hitsNote = `${pattern.shots} shots, ${pattern.damaging} deal damage (ability 210)`;
        hits = (hits * pattern.damaging) / pattern.shots;
      }
    } else if (pattern) {
      hits = pattern.damaging;
      hitsNote = pattern.damaging < pattern.shots
        ? `${pattern.shots} shots, ${pattern.damaging} deal damage (ability 210)`
        : `${pattern.shots} shots (ability 210)`;
    }
    let interval = intervalOverride !== "" ? Number(intervalOverride) : cl.attack_interval ?? 0;
    // PAD, as Aigis.exe computes it (attack-wait getter 0x56a1f0 + 0x56a460):
    //  1. W = class AttackWait; a Set PAD (skill 14) REPLACES it -- an ally's
    //     (party) Set PAD wins over the unit's own, lowest within each side.
    //  2. every percent reduction is computed from W on its own, and only the
    //     strongest applies: PAD = min(W, W x (100 - p) / 100 for each p).
    //  3. ability 18: chance per attack for PAD = 0 (highest chance counts).
    const padRows = rowsOf("PAD");
    const wait = cl.attack_wait;
    const ownSet = facts?.setPad ?? null;
    if ((padRows.length || padZero > 0 || ownSet != null) && wait != null && interval > 0) {
      let pad = wait;
      const setOf = (rows: BuffRow[]) => rows.filter((r) => r.ns === "skill" && r.t === 14).map((r) => r.v);
      const party = setOf(padRows.filter((r) => !ownRows.has(r)));
      // the unit's own skill Set PAD (a self row, not in the buff index)
      const mine = [...setOf(padRows.filter((r) => ownRows.has(r))), ...(ownSet != null ? [ownSet] : [])];
      const sets = party.length ? party : mine;
      if (sets.length) {
        pad = Math.min(...sets);
        steps.push({ label: "Set PAD", value: `${pad}f`,
          note: `replaces ${wait}f${sets.length > 1 ? `, lowest of ${sets.length}` : ""}${party.length && mine.length ? ", ally's overrides own" : ""}` });
      }
      const reds = padRows.filter((r) => !(r.ns === "skill" && r.t === 14));
      if (reds.length) {
        const best = reds.reduce((a, r) => (r.v > a.v ? r : a));
        const before = pad;
        pad = Math.min(pad, Math.trunc((pad * Math.max(0, 100 - best.v)) / 100));
        steps.push({ label: `PAD -${best.v}% (${best.n})`, value: `${pad}f`,
          note: `from ${before}f${reds.length > 1 ? `; strongest of ${reds.length}, reductions do not stack` : ""}` });
      }
      if (padZero > 0) {
        const c = procMode === "always" ? 1 : procMode === "never" ? 0 : padZero / 100;
        const before = pad;
        pad = pad * (1 - c);
        steps.push({ label: `No-PAD chance ${padZero}%`, value: `${fmt(pad)}f`, note: `from ${before}f, ${procMode === "expected" ? "expected value" : procMode}` });
      }
      interval = interval - wait + pad;
    }
    const dps = interval > 0 ? (perHit * hits * 60) / interval : 0;
    steps.push({ label: "Hits per attack", value: fmt(hits), note: hitsNote });
    steps.push({ label: "Attack interval", value: `${interval}f (${(interval / 60).toFixed(2)}s)` });
    steps.push({ label: "DPS per target", value: fmt(dps), em: true });
    return { steps, dps, targets, facts, perHit, atkFinal, interval };
  };

  const resNo = calc(false);
  const resSkill = stage ? calc(true) : null;
  const ttk = (r: ReturnType<typeof calc>) => (r && r.dps > 0 && eHp > 0 ? `${fmt(eHp / r.dps)}s` : "-");
  const ownMatch = (e: OwnEffect): Tri =>
    e.exprs.reduce<Tri>((acc, x) => both(acc, evaluate(x, ownCtx(!!stage, vals))), true);
  const patchBuffer = (id: number, fn: (b: BufferSel) => BufferSel) =>
    setBuffers((cur) => cur.map((b) => (b.id === id ? fn(b) : b)));
  const addBuffer = (id: number) => {
    if (buffers.some((b) => b.id === id)) return;
    loadJSONFile<Unit>(`unit/${id}`).then((x) => {
      setBufUnits((cur) => ({ ...cur, [id]: x }));
      const sk = x.skills as Record<string, UnitSkill | null | undefined>;
      const slot0: SlotKey = sk.awakened ? "awakened" : sk.base ? "base" : "none";
      setBuffers((cur) => cur.some((b) => b.id === id) ? cur : [...cur, {
        id, tier: Math.max(0, x.classes.length - 1), slot: slot0, stage: 0, deployed: true, skillOn: slot0 !== "none", off: {},
      }]);
    }).catch(() => undefined);
  };

  const renderEffects = (b: BufferSel, bu: Unit, isSelf: boolean) => {
    if (!buffIndex) return null;
    const effs = bufferEffects(b, bu, buffIndex, configs);
    const shown = effs.filter((e) => showAll || effectState(e, b, bu) !== false);
    if (!shown.length) return <p className="muted small">{L("No buffs from this setup reach the selected unit.", "この設定から対象ユニットに届くバフはありません。")}</p>;
    return (
      <div className="aigis-dps-own-wrap">
        <table className="dps-own">
          <tbody>
            {shown.map((e) => {
              const st = effectState(e, b, bu, vals);
              const on = !isOff(b, e) && catOn[e.cat];
              return (
                <tr key={e.key} className={st !== true || !on ? "dps-na" : ""}>
                  <td>
                    <input type="checkbox" checked={!isOff(b, e)} disabled={isSelf}
                      onChange={(ev) => patchBuffer(b.id, (x) => {
                        const off = { ...x.off, [e.key]: !ev.target.checked };
                        if (e.legacyKey) delete off[e.legacyKey];
                        return { ...x, off };
                      })} />
                  </td>
                  <td><span className="dps-badge">{catLabel(e.cat, CATS.find((c) => c.k === e.cat)?.label ?? e.cat)}</span></td>
                  <td><strong>{e.value}</strong></td>
                  <td className="small">{e.label}<div className="muted"><HumanText text={e.target} /></div></td>
                  <td className="small">{st === true ? L("applies", "適用") : st === false ? L("not now", "現在は無効") : "?"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="dps-page">
      <header className="dps-title">
        <div className="dps-title-row">
          <h2>{L("DPS calculator", "DPS計算機")}</h2>
          <button className="dps-share" onClick={shareLink} disabled={unitId == null}
            title={L("Copy a link that restores this whole setup", "この設定を復元するリンクをコピー")}>
            {copied ? L("Link copied", "リンクをコピーしました") : L("Share", "共有")}
          </button>
        </div>
        <p className="muted small">
          {L("Not decoded, so left as model options: the physical damage floor, how separate buff groups combine, and how several damage modifiers combine.", "未解析のため設定項目にしています: 物理ダメージの下限、別種類のバフの組み合わせ方、複数のダメージ補正の組み合わせ方。")}
        </p>
      </header>
      <div className="dps-layout">
      <div className="dps-main">

      {/* ------------------------------------------------ unit */}
      <section className="dps-section">
        <h3>{L("Unit", "ユニット")}</h3>
        <UnitSearch placeholder={L("pick unit (name / id)…", "ユニットを選択 (名前・ID)…")} onPick={setUnitId} />
        {unitId != null && !u && <div className="loading">{L("loading…", "読み込み中…")}</div>}
        {u && cl && (
          <>
            <div className="cg-card-head">
              <img src={unitImageUrl("icon", u.id)} alt="" />
              <div>
                <strong><Link to={`/units/${u.id}`}>{gameName(u.name_en, u.name)}</Link></strong> <span className="muted">#{u.id}</span>
                <div className="muted small">
                  {cl.name} · {String(cl.attack_attribute)} · {L("{n} target(s)", "対象 {n}", { n: cl.max_target ?? 1 })} · {L("interval", "攻撃間隔")} {cl.attack_interval}f
                  {cl.attack_wait != null && ` (PAD ${cl.attack_wait}f)`}
                </div>
              </div>
            </div>
            <div className="cg-ctl-group">
              <label className="cg-ctl">{L("Class", "クラス")}
                <select value={clsIdx} onChange={(e) => setClsIdx(Number(e.target.value))}>
                  {classes.map((c, i) => <option key={c.class_id} value={i}>{CC_LABEL[c.cc] ?? `cc${c.cc}`} — {c.name}</option>)}
                </select>
              </label>
              <Sel label={L("Level", "レベル")} value={level} set={setLevel}
                opts={[["max", `${L("max", "最大")} (${cl.stats[cl.stats.length - 1]?.level})`], ["1", "1"]]} />
              <Sel label={L("Skill", "スキル")} value={slot} set={(v) => { setSlot(v); setStageIdx(0); }} opts={skillOptions(u)} />
              {stages.length > 1 && (
                <label className="cg-ctl">{L("Stage", "段階")}
                  <select value={stageIdx} onChange={(e) => setStageIdx(Number(e.target.value))}>
                    {stages.map((s, i) => <option key={s.id} value={i}>{i + 1}: {gameName(s.name_en, s.name)}</option>)}
                  </select>
                </label>
              )}
              <label className={`cg-pill${useAff ? " on" : ""}`}>
                <input type="checkbox" checked={useAff} onChange={(e) => setUseAff(e.target.checked)} />
                {L("Max affection ATK", "好感度最大の攻撃力")}
              </label>
              <label className="cg-ctl">{L("Attack interval (f)", "攻撃間隔 (f)")}
                <input type="number" min={1} value={intervalOverride !== "" ? intervalOverride : cl.attack_interval ?? 0}
                  onChange={(e) => setIntervalOverride(e.target.value)} />
              </label>
            </div>
          </>
        )}
      </section>

      {/* ------------------------------------------------ enemy + model */}
      <section className="dps-section">
        <h3>{L("Enemy", "敵")}</h3>
        <div className="cg-ctl-group">
          <NumInput label="HP" value={eHp} set={setEHp} />
          <NumInput label={L("DEF", "防御力")} value={eDef} set={setEDef} />
          <NumInput label={L("MR %", "魔法耐性 %")} value={eMr} set={setEMr} max={100} />
        </div>
        <details className="dps-model">
          <summary className="small">{L("Model options (not decoded)", "計算の設定 (未解析)")}</summary>
          <div className="cg-ctl-group">
            <Sel label={L("Chance procs", "確率発動")} value={procMode} set={setProcMode}
              opts={[["expected", L("expected value", "期待値")], ["always", L("always proc", "必ず発動")], ["never", L("never proc", "発動しない")]]} />
            <label className="cg-ctl" title={L("Physical hits deal at least this percent of ATK.", "物理攻撃は最低でも攻撃力のこの割合のダメージを与えます。")}>{L("Min dmg % of ATK", "最低ダメージ (攻撃力の%)")}
              <input type="number" min={0} max={100} value={floorPct} onChange={(e) => setFloorPct(Number(e.target.value) || 0)} />
            </label>
            <Sel label={L("Buff groups", "バフの種類")} value={combine} set={setCombine} opts={[["multiply", L("multiply", "乗算")], ["add", L("add percents", "加算")]]} />
            <Sel label={L("Damage modifiers", "ダメージ補正")} value={dmgCombine} set={setDmgCombine}
              opts={[["highest", L("highest only", "最大のみ")], ["multiply", L("multiply", "乗算")]]} />
          </div>
        </details>
      </section>

      {/* ------------------------------------------------ conditions */}
      {u && cl && (
        <section className="dps-section">
          <h3>{L("Conditions", "条件")}</h3>
          {controls.length === 0 && <p className="muted small">{L("No conditions in the current setup.", "現在の設定に条件はありません。")}</p>}
          <div className="dps-conds">
            {controls.filter((c) => c.kind === "slider").map((c) => (
              <label key={c.key} className="cg-slider">
                <span>{c.label}: <b>{Number(valueOf(c))}</b></span>
                <input type="range" min={c.min} max={c.max} value={Number(valueOf(c))}
                  onChange={(e) => setVals({ ...vals, [c.key]: Number(e.target.value) })} />
              </label>
            ))}
            {controls.filter((c) => c.kind === "toggle").map((c) => (
              <label key={c.key} className="cg-toggle">
                <input type="checkbox" checked={!!valueOf(c)} onChange={(e) => setVals({ ...vals, [c.key]: e.target.checked })} />
                {c.label}
              </label>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------------ own effects */}
      {u && cl && (
        <section className="dps-section">
          <h3>{L("Unit's own conditional effects", "ユニット自身の条件付き効果")}</h3>
          {own.length === 0 && <p className="muted small">{L("No conditional damage / ATK effects on this class tier.", "このクラスに条件付きのダメージ・攻撃力効果はありません。")}</p>}
          {own.length > 0 && (
            <div className="aigis-dps-own-wrap">
              <table className="dps-own">
                <thead><tr><th>{L("Use", "使用")}</th><th>{L("Effect", "効果")}</th><th>{L("Value", "値")}</th><th>{L("Condition", "条件")}</th><th>{L("Active", "有効")}</th></tr></thead>
                <tbody>
                  {own.map((e) => {
                    const m = ownMatch(e);
                    return (
                      <tr key={e.key} className={m === false || ownOff[e.key] ? "dps-na" : ""}>
                        <td><input type="checkbox" checked={!ownOff[e.key]} onChange={(ev) => setOwnOff({ ...ownOff, [e.key]: !ev.target.checked })} /></td>
                        <td>{e.label} <span className="muted small">({e.src}, ability {e.type})</span></td>
                        <td>
                          {e.kind === "dmg" && `x${e.value / 100}${e.chance != null && e.chance < 100 ? ` (${e.chance}% chance)` : ""}`}
                          {e.kind === "atk_pct" && `+${e.value}%`}
                          {e.kind === "true_chance" && `${e.value}% true damage`}
                          {e.kind === "pad_zero" && `${e.value}% chance PAD = 0`}
                          {e.kind === "count" && (() => {
                            const maxN = e.cap != null && e.value > 0 ? Math.ceil(e.cap / e.value) : 20;
                            const n = ownCount[e.key] ?? 0;
                            return (
                              <label className="cg-slider">
                                <span>+{e.value}% per {e.countLabel?.replace(/s$/, "")}{e.cap != null ? `, cap ${e.cap}%` : ""} — {e.countLabel}: <b>{n}</b></span>
                                <input type="range" min={0} max={maxN} value={n}
                                  onChange={(ev) => setOwnCount({ ...ownCount, [e.key]: Number(ev.target.value) })} />
                              </label>
                            );
                          })()}
                        </td>
                        <td className="small"><HumanText text={e.cond} /></td>
                        <td>{m === true ? L("yes", "はい") : m === false ? L("no", "いいえ") : "?"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ------------------------------------------------ possession / War God Blessing */}
      {u && cl && (
        <section className="dps-section">
          <h3>{L("Possession buffs & War God Blessings", "所持効果・戦神の加護")}</h3>
          <p className="muted small">
            {L("Tick the units in your 1st barrack and the blessings you have; units marked owned on the Collection page start ticked. Only entries that can reach this unit are listed. Rows sharing a stack key keep the highest; different keys add up.", "第一兵舎にいるユニットと所持している戦神の加護にチェックを入れてください。コレクションで所持にしたユニットは最初からチェックされます。このユニットに届くものだけを表示します。スタックキーが同じものは最大値、異なるものは加算です。")}
          </p>
          {(["possession", "blessing"] as const).map((kind) => {
            const list = extras.filter((it) => it.kind === kind && (showAll || itemState(it) !== false));
            const on = list.filter(isExtraOn).length;
            return (
              <details key={kind} className="aigis-dps-extra" open={extraOpen[kind] ?? on > 0}
                onToggle={(ev) => {
                  const open = (ev.currentTarget as HTMLDetailsElement).open;
                  if (open !== (extraOpen[kind] ?? on > 0)) setExtraOpen({ ...extraOpen, [kind]: open });
                }}>
                <summary>
                  {kind === "possession" ? L("Possession buffs (1st barrack)", "所持効果 (第一兵舎)") : L("War God Blessings", "戦神の加護")}
                  {" "}<span className="muted small">({on}/{list.length})</span>
                </summary>
                {list.length === 0 ? <p className="muted small">{L("None reach this unit.", "このユニットに届くものはありません。")}</p> : (
                  <div className="aigis-dps-own-wrap">
                    <table className="dps-own">
                      <tbody>
                        {list.map((it) => {
                          const st = itemState(it, vals);
                          return (
                            <tr key={it.key} className={!isExtraOn(it) || st === false ? "dps-na" : ""}>
                              <td><input type="checkbox" aria-label={it.title} checked={isExtraOn(it)}
                                onChange={(ev) => setExtraOn({ ...extraOn, [it.key]: ev.target.checked })} /></td>
                              <td>
                                {it.owner != null && <img className="aigis-dps-extra-icon" src={unitImageUrl("icon", it.owner)} alt="" loading="lazy" />}
                                {it.owner != null ? <Link to={`/units/${it.owner}`}>{it.title}</Link> : it.title}
                                {it.owner != null && <span className="muted small"> #{it.owner}</span>}
                                {it.owner != null && ownedSet.has(it.owner) && <span className="muted small"> · {L("in your collection", "所持")}</span>}
                                {overriddenBy.has(it.key) && (
                                  <div className="muted small">{L("overridden by {n} (same stack key)", "{n} が優先 (同じスタックキー)", { n: overriddenBy.get(it.key)! })}</div>
                                )}
                              </td>
                              <td className="small">
                                {it.rows.map((x, i) => (
                                  <div key={i}><strong>{extraValue(x)}</strong>{x.cond !== "always" && <span className="muted"> — <HumanText text={x.cond} /></span>}</div>
                                ))}
                              </td>
                              <td className="small">{st === true ? L("applies", "適用") : st === false ? L("not now", "現在は無効") : "?"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </details>
            );
          })}
        </section>
      )}

      {/* ------------------------------------------------ buffers */}
      <section className="dps-section">
        <h3>{L("Buffers", "バフ役")}</h3>
        <p className="muted small">
          {L("Each buffer applies every buff of its chosen class tier and skill that can reach the selected unit. Rows sharing a stack key keep the highest; sortie/deployment buffs add up; other groups keep the highest.", "各バフ役は、選んだクラスとスキルのうち対象ユニットに届くすべてのバフを適用します。スタックキーが同じものは最大値、出撃・配置バフは加算、その他の種類は最大値を取ります。")}
        </p>
        <div className="cg-ctl-group">
          {CATS.map((c) => (
            <label key={c.k} className={`cg-pill${catOn[c.k] ? " on" : ""}`}>
              <input type="checkbox" checked={catOn[c.k]} onChange={(e) => setCatOn({ ...catOn, [c.k]: e.target.checked })} />
              {catLabel(c.k, c.label)}
            </label>
          ))}
        </div>
        <div className="cg-ctl-group">
          <UnitSearch placeholder={L("add buffer (unit name / id)…", "バフ役を追加 (名前・ID)…")} onPick={addBuffer}
            exclude={new Set([...buffers.map((b) => b.id), ...(u ? [u.id] : [])])} />
          <label className={`cg-pill${selfBuff ? " on" : ""}`}>
            <input type="checkbox" checked={selfBuff} onChange={(e) => setSelfBuff(e.target.checked)} />
            {L("Count this unit's own buffs on itself", "このユニット自身のバフも含める")}
          </label>
          <label className={`cg-pill${showAll ? " on" : ""}`}>
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            {L("Show rows that cannot apply", "適用されない行も表示")}
          </label>
        </div>

        {selfBuff && u && cl && buffIndex && (
          <div className="dps-buffer">
            <div className="dps-buffer-head">
              <img src={unitImageUrl("icon", u.id)} alt="" />
              <strong><Link to={`/units/${u.id}`}>{gameName(u.name_en, u.name)}</Link></strong> <span className="muted small">{L("(itself — follows the unit settings above)", "(自身 — 上のユニット設定に従う)")}</span>
            </div>
            {renderEffects(allBuffers(!!stage)[0].b, u, true)}
          </div>
        )}

        {buffers.map((b) => {
          const bu = bufUnits[b.id];
          if (!bu) return <div key={b.id} className="loading">{L("loading #{id}…", "#{id} を読み込み中…", { id: b.id })}</div>;
          const bcl = bu.classes[Math.min(b.tier, bu.classes.length - 1)];
          const sk = b.slot === "none" ? null : (bu.skills as Record<string, UnitSkill | null | undefined>)[b.slot];
          return (
            <div key={b.id} className="dps-buffer">
              <div className="dps-buffer-head">
                <img src={unitImageUrl("icon", bu.id)} alt="" />
                <strong><Link to={`/units/${bu.id}`}>{gameName(bu.name_en, bu.name)}</Link></strong> <span className="muted">#{bu.id}</span>
                <label className="cg-ctl">{L("Class", "クラス")}
                  <select value={b.tier} onChange={(e) => patchBuffer(b.id, (x) => ({ ...x, tier: Number(e.target.value) }))}>
                    {bu.classes.map((c, i) => <option key={c.class_id} value={i}>{CC_LABEL[c.cc] ?? `cc${c.cc}`} — {c.name}</option>)}
                  </select>
                </label>
                <Sel label={L("Skill", "スキル")} value={b.slot} set={(v) => patchBuffer(b.id, (x) => ({ ...x, slot: v, stage: 0, skillOn: v !== "none" }))}
                  opts={skillOptions(bu)} />
                {(sk?.stages?.length ?? 0) > 1 && (
                  <label className="cg-ctl">{L("Stage", "段階")}
                    <select value={b.stage} onChange={(e) => patchBuffer(b.id, (x) => ({ ...x, stage: Number(e.target.value) }))}>
                      {sk!.stages.map((s, i) => <option key={s.id} value={i}>{i + 1}: {gameName(s.name_en, s.name)}</option>)}
                    </select>
                  </label>
                )}
                <label className={`cg-pill${b.deployed ? " on" : ""}`}>
                  <input type="checkbox" checked={b.deployed} onChange={(e) => patchBuffer(b.id, (x) => ({ ...x, deployed: e.target.checked }))} />
                  {L("Deployed", "出撃中")}
                </label>
                {b.slot !== "none" && (
                  <label className={`cg-pill${b.skillOn ? " on" : ""}`}>
                    <input type="checkbox" checked={b.skillOn} onChange={(e) => patchBuffer(b.id, (x) => ({ ...x, skillOn: e.target.checked }))} />
                    {L("Skill active", "スキル発動中")}
                  </label>
                )}
                <button className="dps-remove" title={L("remove buffer", "バフ役を外す")} onClick={() => setBuffers(buffers.filter((x) => x.id !== b.id))}>{L("remove", "外す")}</button>
              </div>
              {bcl && renderEffects(b, bu, false)}
            </div>
          );
        })}
      </section>

      </div>
      <aside className="dps-side">
      {/* ------------------------------------------------ results */}
      {resNo && (
        <section className="dps-section dps-results">
          <h3>{L("Result", "結果")}</h3>
          <div className="dps-tiles">
            {[["No skill", resNo] as const, ...(resSkill ? [[SLOT_LABEL[slot], resSkill] as const] : [])].map(([title, r]) => (
              <div key={title} className="dps-tile">
                <div className="dps-tile-title">{slotTitle(title)}</div>
                <div className="dps-tile-value">{fmt(r.dps)}</div>
                <div className="dps-tile-sub">{L("DPS / target", "DPS / 1体")}{r.targets > 1 ? L(" · {d} on {n}", " · {n}体で {d}", { d: fmt(r.dps * r.targets), n: r.targets }) : ""}</div>
                <div className="dps-tile-sub">{ttk(r) !== "-" ? L("kills in {t}", "{t}で撃破", { t: ttk(r) }) : L("set enemy HP for time to kill", "敵のHPを入力すると撃破時間を表示")}</div>
              </div>
            ))}
          </div>
          <table className="dps-result">
            <thead>
              <tr><th></th><th>{L("ATK", "攻撃力")}</th><th>{L("per hit", "1ヒット")}</th><th>{L("interval", "攻撃間隔")}</th><th>DPS</th></tr>
            </thead>
            <tbody>
              {[["No skill", resNo] as const, ...(resSkill ? [[SLOT_LABEL[slot], resSkill] as const] : [])].map(([title, r]) => (
                <tr key={title}>
                  <td>
                    {slotTitle(title)}
                    {r.facts?.duration != null && <div className="muted small">{r.facts.duration}s · CD {r.facts.cooldown ?? "-"}s</div>}
                  </td>
                  <td>{r.atkFinal}</td><td>{fmt(r.perHit)}</td><td>{r.interval}f</td><td>{fmt(r.dps)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="dps-steps">
            {[["No skill", resNo] as const, ...(resSkill ? [[SLOT_LABEL[slot], resSkill] as const] : [])].map(([title, r]) => (
              <div key={title}>
                <h4>{L("{t} — breakdown", "{t} — 内訳", { t: slotTitle(title) })}</h4>
                <table className="dps-breakdown">
                  <tbody>
                    {r.steps.map((s, i) => (
                      <tr key={i} className={s.em ? "em" : ""}>
                        <td>{(getLang() === "ja" && STEP_JA[s.label]) || s.label}{s.note && <div className="dps-note">{s.note}</div>}</td><td>{s.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>
      )}
      </aside>
      </div>
    </div>
  );
}
