// How a buff_index row's value reads: shared by the buff ranking and the unit search.
import type { BuffRow } from "./types";

// skill mul3 values are normally "percent of base" TOTAL multipliers (130 =
// x1.3) -- EXCEPT 204/205 (UP-Consuming ATK/DEF buff), whose value is a
// percent to ADD (cap 80 = +80% = x1.8, not x0.8).
export const SKILL_ADDITIVE_PCT = new Set([204, 205]);
// ability percent buffs are normally "+X%" ADDITIVE (stacks on top of
// 100%) -- EXCEPT ids whose own template is "→ {p1}%" (already a TOTAL
// percent-of-base multiplier, not a delta): Deployment Spot 134/135/136,
// Placement 207, Conqueror-type 197/198/199, Lukifer Death HP/ATK/DEF/MR
// buff 155/156/157/158. Bard 304-307 do NOT belong here -- their raw
// MulMax is additive (+X%) same as Sortie/Deployment; a bare, unboosted
// MulMax (e.g. a carrier with no boost skill at all) would otherwise
// render as a bogus "x0.25 debuff" instead of "+25%".
export const ABILITY_MULTIPLIER_PCT = new Set([134, 135, 136, 155, 156, 157, 158, 197, 198, 199, 207,
  221]);

// skill 14 (Set PAD): sets PAD to a flat frame count, lower is better --
// the opposite direction/shape of every other group.
export const isSetPad = (r: BuffRow) => r.ns === "skill" && r.t === 14;

// "_DEBUFF" stats are enemy-facing reductions; PAD_REDUCTION/CDR are ALLY
// buffs but still phrased as a reduction -- none of these are ever shown
// as a multiplier, always a plain "-X%". PAD_DEBUFF is the exception among
// the enemy-facing stats: it LENGTHENS enemy post-attack delay, so it keeps
// the "+X%" form.
export const isReduction = (r: BuffRow) =>
  r.stat !== "PAD_DEBUFF" &&
  (r.stat.endsWith("_DEBUFF") || r.stat === "PAD_REDUCTION" || r.stat === "CDR");

/** Whether the row's value is a total multiplier (130 = x1.3) rather than an amount. */
export const isMultiplier = (r: BuffRow) =>
  !r.vk && !r.fl && !isSetPad(r) && !isReduction(r) &&
  ((r.ns === "skill" && !SKILL_ADDITIVE_PCT.has(r.t)) || (r.ns === "ability" && ABILITY_MULTIPLIER_PCT.has(r.t)));

/** The row's size as a plain amount: a multiplier becomes its percent increase (x1.3 -> 30). */
export const buffAmount = (r: BuffRow): number => (isMultiplier(r) || r.vk === "mul" ? r.v - 100 : r.v);
