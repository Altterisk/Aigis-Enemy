// Shapes of the exported JSON. The export COMPACTS the data (drops null / false /
// empty / zero-ish fields), so almost everything is OPTIONAL -- a missing field
// means "the default" (0, false, [], "", null). Treat optional accordingly.

export type DamageType = "physical" | "magical" | "true";

// raw affection-gift bonus: `type` is the game's BonusType enum (1=HP,
// 2=ATK, 3=DEF, 4=Range, 6=Speed stat bonuses; 5=MR, 7=Skill duration +%,
// 8=Skill CD -%, 9=Physical evasion special attributes; others unlabeled),
// `raw` is the unresolved BonusNum -- the frontend applies full/half-bloom
// scaling and stat mods to stat bonuses only; special types show raw.
export interface AffectionBonus {
  type: number;
  raw: number;
  slot?: number; // card slot 1/2 = 100% affection bonus, 3 = 150% bonus
}

// one resolved influence row of a SpEff / quest term.
export interface Effect {
  kind?: "specialty" | "term";
  influence: number;
  params?: number[];
  ext?: string;
  expression?: string;
}

// SpEff id (string) -> its influence rows.
export type SpecialtyConfig = Record<string, Effect[]>;

// decoded on-hit status from the missile Property field.
export interface MissileOnHit {
  kind: string;        // DOT / スタック式DOT / 攻撃遅延 / ステータス低下
  duration_f?: number;
  interval_f?: number;
  pct_hp?: number;     // percent of MAX HP per tick
  flat?: number;       // fixed damage per tick
  uses_atk?: boolean;
  attack_interval_f?: number;              // 攻撃遅延: raw frame count (unverified semantics)
  stat_down?: { atk?: number; def?: number; mr?: number }; // ステータス低下: raw % (TO vs BY unverified)
  priority?: number;                       // 上書き優先度
  expire_duration_only?: boolean;          // 効果時間のみで消滅
  relief?: boolean;                        // 症状緩和
  effect_name?: string;                    // 演出 (visual)
  other?: Record<string, string>;          // unrecognized Property keys, verbatim
}

// missile splash / slow / deflect / on-hit status (only present when noteworthy).
export interface Missile {
  speed?: number;
  splash?: number | null;
  slow?: [number, number] | null;
  deflectable?: boolean | null;
  // PenetrateType != 0: travelling projectile that hits every enemy it
  // passes through; width = ColDiameter collision width.
  penetrate?: number | null;
  width?: number | null;
  heal?: boolean | null;
  blast_residue?: [number, number] | null; // lingering blast [time, interval] frames (raw)
  on_hit?: MissileOnHit | null;
  // blank Missile.atb row: no sprite, speed, hit effect or damage -- an empty
  // slot (e.g. filler entries in a type-210 per-shot missile list)
  empty?: boolean | null;
}

// per-spawn EntryCommand scripts.
export interface Commands {
  raw?: string;
  sets_flags?: [number, number][];
  flag_checks?: string[];
  mode_changes?: number;
  force_dead?: boolean;
  on_destroy?: boolean;
  on_mode_changed?: boolean;
}

// structured route @OnEvent behaviour.
export interface RouteBehaviour {
  hold?: { routes: number; held: number; release_flags?: number[] | null } | null;
  transforms?: { flag: number | null; val: number | null; to: number | null; wait?: number }[];
  sets_flags?: [number, number, number | null][];
  calls_event?: number[];
  reroutes?: string[];
  creates_obj?: number;
  creates_guest?: number;
  force_dead?: boolean;
  battle_styles?: string[];
}

// one form / variant of a stage enemy.
export interface StageEnemyForm {
  tags?: string[];
  fixture?: boolean;
  /** 置物 / 分身: left out of the game's enemy count (a marker, not a kill target). */
  uncounted?: boolean;
  hp?: number;
  attack?: number;
  base_hp?: number;
  base_attack?: number;
  damage_type?: DamageType;
  armor_defense?: number;
  magic_defense?: number;
  attack_range?: number;
  attack_speed?: number;
  attack_wait?: number;
  attack_interval?: number | null;
  move_speed?: number;
  gain_cost?: number;
  dot_rate?: number;
  assassin_resist?: number;
  transform_resist?: number;
  pattern_id?: number;
  race_id?: number | null;
  special_effect_id?: number | null;
  missile?: Missile | null;
  missile_id?: number | null;
  master_id?: number | null;
  global_id?: number | null;
  ranged?: boolean;
  change_to?: number | null;
  change_condition?: number | null;
}

// the same body changing in place at an HP threshold (condition = Param_ChangeCondition).
export interface StageEnemyPhase extends StageEnemyForm {
  condition: number;
  variants?: StageEnemyForm[];
}

// a stage enemy entry (a base form, with variants + spawn/transform metadata).
export interface StageEnemy extends StageEnemyForm {
  enemy_id: number;
  source?: string;
  count?: number;
  level?: number;
  form_index?: number;
  form_count?: number;
  variants?: StageEnemyForm[];
  phases?: StageEnemyPhase[];
  from_condition?: number | "sp_change" | null;
  to_condition?: number | null;
  from_flag?: [number, number] | null;
  to_flag?: [number, number] | null;
  trigger_ticks?: number | null;
  to_ticks?: number | null;
  to_global_id?: number | null;
  timed_wait?: number | null;
  sp_change_to?: number[];
  spawned_on_death_by?: number[];
  spawn_sec?: number;
  commands?: Commands | null;
  route_behaviour?: RouteBehaviour | null;
}

// one spoken line of stage dialogue. face is a compact ref resolved by the
// frontend: "u<cardId>" base unit icon, "u<cardId>a<tier>" awakened icon,
// "l<missionId>_<faceId>" exported NPC face (talk-face/), null/absent = none.
export interface DialogueLine {
  name?: string;
  text?: string;
  face?: string | null;
}

// one dialogue scene (a CallEvent group) + how it triggers.
export interface DialogueSection {
  trigger?: "start" | "battle" | "end" | "enemy_spawn" | "enemy_event" | "enemy_death" | "route" | "story";
  at_sec?: number | null;
  enemy_id?: number;
  enemy_ids?: number[];
  lines?: DialogueLine[];
}

// per-mission out-of-battle story talk (data/talk/<missionId>.json).
export interface StoryTalk {
  mission_id: number;
  sections: DialogueSection[];
}

// per-unit speech (data/speech/<cardId>.json): status-screen quotes +
// affection/trust conversation scenes.
export interface SpeechQuote {
  at?: number;          // affection/trust % the quote unlocks at
  adjutant?: boolean;   // shown while set as adjutant instead of a threshold
  text: string;
  text_en?: string;     // machine translation (translate_speech.py)
}

export interface SpeechScene {
  scene?: number;       // absent on harlem-quest scenes from prev03
  at?: number | null;   // 30 (LoveEv1) for scene 1, 100 for scene 2
  quest?: boolean;      // extra scene unlocked by the unit's harlem quest
  // name_en comes from the durable speaker record (build_speaker_names.py);
  // a line with no name is Prince-POV narration.
  lines: { name?: string | null; name_en?: string; text: string; text_en?: string }[];
}

export interface UnitSpeech {
  id: number;
  quotes?: SpeechQuote[];
  quotes2?: string[];   // second quote block (Flavor2); trigger unverified
  quotes2_en?: string[];  // parallel to quotes2
  scenes?: SpeechScene[];
}

// full stage (per-stage file).
export interface Stage {
  quest_id: number;
  name?: string;
  description?: string;
  // machine translations (python/translate_stages.py)
  name_en?: string;
  description_en?: string;
  modifier_notes?: string[];
  event?: string | null;
  event_category?: string | null;
  mission_id?: number | null;
  map_no?: number;
  entry_no?: number;
  level?: number;
  multiplier?: number;
  charisma?: number;
  stamina?: number;
  exp?: number;
  gold?: number;
  drops?: StageDrop[];
  capacity?: number;
  start_cost?: number;
  active?: boolean;
  modifiers?: Effect[];
  popups?: string[];
  dialogue?: DialogueSection[];
  story_talk?: boolean; // legacy exports; availability now uses one mission list
  enemies?: StageEnemy[];
  hard?: {
    multiplier?: number;
    modifiers?: Effect[];
  } | null;
  map?: StageMapInfo | null;
}

// A deployment spot or base on the map, in map pixels. k: b = base, m = melee, r = ranged.
export interface MapSpot {
  k: "b" | "m" | "r";
  x: number;
  y: number;
  id: number; // Location ObjectID; spots are sorted by it
  dmg?: [number, number]; // damage tile: [fixed damage, interval in ticks (60/s)] to the unit on it
  // buff spot: [ability influence (134 HP, 135 ATK, 136 DEF, 137 MR, 202 range), p1 percent (100 = none), p2 flat]
  // for the unit placed on it, from the guest card the quest puts there
  buff?: [number, number, number][];
}

// A map change from the spawn scripts: +s/-s add/remove a spot, +fx/-fx an effect object (cloud, map piece).
export type MapOp =
  | { op: "+s"; name: string; id: number; k: MapSpot["k"]; x: number; y: number }
  | { op: "-s"; name: string }
  | { op: "+fx"; name: string; fx: string; x: number; y: number }
  | { op: "-fx"; name: string };

// t = seconds into the battle for "time"; the other triggers have no fixed time.
// by = stage enemy ids the trigger belongs to; spot = the spot ObjectID of a "spot" hook;
// hook = the game's hook name (OnDead, ...); cond = the stage condition it needs.
export interface MapEvent {
  t: number | null;
  when: "time" | "event" | "defeat" | "attack" | "route" | "hook" | "spot";
  ops: MapOp[];
  by?: number[];
  spot?: number;
  hook?: string;
  cond?: string;
}

// image = maps/<image>.webp
export interface StageMapInfo {
  image: string;
  w: number;
  h: number;
  spots: MapSpot[];
  events?: MapEvent[];
}

// slim stage-list index entry.
export interface StageIndexEntry {
  quest_id: number;
  name?: string;
  name_en?: string | null;
  description_en?: string | null;
  event?: string | null;
  event_category?: string | null;
  mission_id?: number | null;
  multiplier?: number;
  map_no?: number;
  active?: boolean;
  enemy_count?: number;
  marker_count?: number;
  map?: string | null; // maps/<map>.webp
  charisma?: number;
  stamina?: number;
  exp?: number;
  gold?: number;
  drops?: StageDrop[];
  start_cost?: number; // starting UP
  capacity?: number; // max units deployed
  modifiers?: Effect[];
  description?: string;
}

// One quest drop slot: a unit card or an item (drop_items.json key); c = enemies carrying it.
export interface StageDrop {
  card?: number;
  item?: number;
  c?: number;
}

// drop_items.json: drop id -> item name (JP), English name when known, n = amount one drop gives.
export interface DropItem {
  name?: string;
  en?: string;
  n: number;
  icon?: string; // item-icons/<icon>.png
}

// a global enemy (Enemy.atb row) in enemies.json.
export interface GlobalEnemy {
  id: number;
  type: string;
  weather?: string;
  hp: number;
  attack: number;
  damage_type: DamageType;
  armor_defense?: number;
  magic_defense?: number;
  attack_range?: number;
  attack_speed?: number;
  move_speed?: number;
  boss?: boolean;
  sky?: boolean;
  tags?: string[];
  influences?: number[];
  change_to?: number | null;
  change_condition?: number | null;
  pattern_id: number;
  special_effect_id?: number | null;
  raw?: { MagicAttack?: number; TypeAttack?: number; ATTACK_TYPE?: number };
}

// influence label tables (templated strings keyed by kind+id).
export interface InfluenceLabels {
  specialty: Record<string, string>;
  term: Record<string, string>;
}

// race id -> { name (JP), en (clean English) }.
export type RaceLabels = Record<string, { name?: string; en?: string }>;

// JP -> EN maps (data/localisation.json, from the txt lists + the
// fandom-wiki crawl; regenerated reuse lists live in
// Data/localisation/generated/).
export interface Localisation {
  classes: Record<string, string>;
  races: Record<string, string>;
  tags: Record<string, string>;      // identity + genus
  skills: Record<string, string>;
  abilities: Record<string, string>;
}

// Machine-translated skill/ability/class DESCRIPTIONS (data/texts.json, built
// by python/translate_descriptions.py), keyed by the raw JP text. Kept out of
// localisation.json -- that one is fetched on every page, while this is
// ~1.6 MB and is loaded only by unit/tag detail pages.
export interface Texts {
  skill_texts: Record<string, string>;
  ability_texts: Record<string, string>;
  class_texts: Record<string, string>;
}

// one PlayerTitle.atb row (data/prince_titles.json). effect 1 HP%, 2 ATK%,
// 3 DEF%, 4 skill-effect up (power = the %); 5 = the Prince becomes `card`.
export interface PrinceTitle {
  title: string;
  group: number;        // one title family; its rows are levels 1..n
  level: number;
  effect: number;
  power: number;
  explan: string;
  card?: number;
  card_name?: string | null;
  card_name_en?: string | null;
  condition?: string;   // in-game unlock text (JP)
  player_rank?: number;
  quests?: number[];
}

// data/war_god_blessings.json: War God Blessing items (ItemID -> name) and
// their AbilityConfig rows, each tagged with the item that gates it.
export interface WarGodBlessings {
  items: Record<string, string>;
  rows: (AbilityInfluence & { item: string; config_id: number })[];
}

// data/possession_buffs.json: every real unit's 【所持効果】 rows (ability
// invoke 7), tagged with the carrier `u`, its ability slot and ability id.
export interface PossessionBuffs {
  rows: (AbilityInfluence & { u: number; slot: string; ability?: number | null })[];
}

export interface PrinceData {
  base: { id: number; name?: string | null; name_en?: string | null };
  titles: PrinceTitle[];
}

// global enemy id -> quest ids it appears in.
export type EnemyStages = Record<string, number[]>;

// ---- units (playable cards) ----------------------------------------------
export type UnitImageKind = "art" | "icon" | "sprite";
// Raw influence row (SkillInfluenceConfig / AbilityConfig). Meanings are NOT
// yet resolved (no label table ported for these ids) -- ids/params shown raw.
// Extra key=value data from the row's ExtendProperty column (e.g. a buff's
// duration/percent/stack-cap that doesn't fit the fixed Param1-4 slots). A
// key's own value can be a LIST (e.g. a charge skill's 20 chained skill ids,
// or type 210's one-missile-id-per-attribute 属性/ミサイルID pairs).
export type InfluenceExtend = Record<string, string | number | (string | number)[]>;

export interface SkillInfluence {
  influence_type?: number;
  target?: string | number;
  mul?: number;
  mul2?: number;
  mul3?: number;
  // this row's cap at max skill level, from _HoldRatioUpperLimit
  // (e.g. mul3=450 base, cap=500 -> "5x at max level").
  mul3_cap?: number;
  // mul3/mul3_cap were filled from the skill's Power/PowerMax (the row's own
  // mul3 was unset -- Power integrated at export, see aigis.unit).
  power_filled?: boolean;
  // the exact skill-text placeholder token this row fills, from the row's
  // Tag0/TagDiff ExtendProperty (e.g. "[ATK]" or "<DEF>").
  tag?: string;
  // influence types 173/177 ("Scaling Attack"/"Scaling no. Targets")
  // decoded: per_tick amount every interval_frames (@60fps), capped at
  // `cap`, direction +1 increasing / -1 decreasing.
  tick_scale?: {
    per_tick?: number; interval_frames?: number; per_sec?: number;
    cap?: number; direction?: number;
  };
  // influence type 21 "Missile": `add` is a Missile.atb id, resolved into
  // its splash/slow/deflect/on-hit facts the same way enemy missiles are.
  missile?: Missile;
  add?: number;
  collision?: number;
  collision_state?: number;
  change_function?: number;
  expression?: string;
  // this row's own gating condition (many SkillTypes are shared templates,
  // e.g. by a card's own AW2A/AW2B paths -- NOT filtered/evaluated, every
  // row is kept and shown with its raw condition so nothing is hidden).
  activate_if?: string;
  extend?: InfluenceExtend;
}

export interface AbilityInfluence {
  influence_type?: number;
  invoke?: string | number;
  target?: string | number;
  params?: number[];
  // Missile.atb ids referenced by extend keys (ミサイルID / ミサイルID1/2 /
  // counter missile), resolved like skill influence 21: id -> facts.
  missiles?: Record<string, Missile>;
  command?: string;
  activate_command?: string;
  // separate gate condition from AbilityConfig.NoChangeCondition -- distinct
  // from both command and activate_command (e.g. a class restriction on a
  // War God Blessing row whose own command is an unrelated HP-ratio check).
  no_change_condition?: string;
  extend?: InfluenceExtend;
}

export type InfluenceSelectionRule =
  | "highest_value"
  | "highest_duration"
  | "forced_priority"
  | "additive"
  | "additive_then_sortie_multiplicative"
  | "highest_within_stack_id"
  | "shared_healing_slot"
  | "new_instance"
  | "replaces_existing";

export interface SkillStage {
  id: number;
  name?: string;
  name_en?: string;
  // target skill ids of this stage's own swap/charge row -- recorded even
  // when the target is NOT inlined (e.g. an AW skill swapping back to the
  // base skill, or the cycle at the end of a charge chain).
  swaps_to?: number[];
  type?: number;
  text?: string;
  power?: number;
  power_max?: number;
  duration?: number;
  duration_max?: number;
  cooldown?: number;
  level_max?: number;
  influences?: SkillInfluence[];
  // Raw group-scoped Type_ChangeFunction, stored once rather than repeated
  // on every influence row.
  group_change_function?: number;
  // from influence type 122 "Add ability config" rows -- the skill also
  // grants these (different id space, kept separate from `influences`).
  linked_ability_influences?: AbilityInfluence[];
  // set on every stage AFTER the first: how this stage was reached --
  // "swap" (influence type 49, permanent replacement after use) or
  // "charge" (influence type 267, charges into a stronger tier, which
  // typically swaps back via its own type-49 row).
  via?: "swap" | "charge";
}

// stages[0] is the skill itself; further stages are what it SWAPS TO after
// use (influence type 49 "Skill swap" chain), e.g. Double Shot -> Triple Shot.
export interface UnitSkill {
  id: number;
  name?: string;
  name_en?: string;
  stages: SkillStage[];
}

export interface UnitSkills {
  base?: UnitSkill | null;
  class_evolved?: UnitSkill | null;
  awakened?: UnitSkill | null;
}

export interface UnitAbility {
  id: number;
  name?: string;
  name_en?: string;
  type?: number;
  text?: string;
  power?: number;
  config_id?: number | null;
  influences?: AbilityInfluence[];
}

export interface UnitToken {
  unit: number;
  no_icon?: boolean;    // not manually deployable -> no deploy icon exists
  unit_name?: string | null;
  class_name?: string | null;
  cost?: number;
  count?: number;
  deploy_max?: number;
  total_max?: number;   // max deployed across ALL the owner's token types
  recast?: number;
  ranged?: boolean;
  range?: number | null;
  block?: number | null;
  max_target?: number | null;
  attack_attribute?: string | number;
  magic_resistance?: number | null;
  missile?: Missile | null;
  description?: string | null;
  // real token effects usually live here (the token class's ClassAbility1:
  // conqueror buffs, placed-on-ally flag 301, transforms...).
  class_ability_influences?: AbilityInfluence[];
  stats?: UnitClassStat[];
  // combat tokens can have their own skill + abilities (mini unit record)
  skills?: UnitSkills;
  abilities?: { default?: UnitAbility | null; awakened?: UnitAbility | null };
}

export interface UnitClassStat {
  level: number;
  hp: number;
  atk: number;
  def: number;
}

export interface UnitClass {
  class_id: number;
  cc: number; // 0 base, 1 CC, 2 AW, 3/4 2nd-AW A/B
  name?: string;
  description?: string;
  ranged: boolean;
  // ClassData.PlaceAttribute, decoded: which deploy spot(s) this class can
  // be placed in -- almost always matches `ranged`, but a handful of units
  // (e.g. #1313 Miriam) are deployable in either spot.
  deploy_slot?: string | null;
  // ClassData.BattleStyle: bit 1 = IsVanguard(), bit 2 = IsRearguard() in condition scripts
  battle_style?: number | null;
  block_num?: number | null; // ClassData.BlockNum as written (`block` is empty for ranged classes)
  range?: number | null;
  block?: number | null;
  max_target?: number;
  attack_attribute?: string | number;
  cost_max?: number;
  cost_min?: number;
  max_level?: number;
  missile_id?: number | null;
  // the class's own missile facts (Mage AoE splash etc.)
  missile?: Missile | null;
  class_ability_id?: number | null;
  class_ability_influences?: AbilityInfluence[];
  // base card MR + this tier's own "MR mod" class-ability bonus (NOT constant
  // across tiers -- see aigis.unit._mr_bonus).
  magic_resistance?: number;
  attack_wait?: number | null;
  // engine frames @60fps (Attack.aod length + attack_wait + 2); null if the
  // PlayerDot archive/animation couldn't be resolved.
  attack_interval?: number | null;
  stats: UnitClassStat[];
  tokens: UnitToken[];
  materials: string[];
}

export interface UnitSpecial {
  type?: number;
  // resolved label for confirmed Type_Specialty ids only (see
  // aigis.unit.UNIT_SPECIALTY); null = unconfirmed, shown as raw type/value.
  name?: string | null;
  value?: number;
  params?: number[];
  command?: string | null;
}

// A skin (SkinPackage.atb): `id` is the skin number (art + icon file name).
export interface Skin {
  id: number;
  name?: string | null;
  face?: number;
  artist?: string | null;
  artist_r18?: string | null;
  item?: string;     // unlock item (get_skin_NNNNN)
  free?: boolean;    // FreeCondition 1: no unlock item
  shop?: { price: number; open: string; close: string }[]; // 神聖結晶 price
}

// data/skins.json: every skin once, with the cards that list it.
export interface SkinWithCards extends Skin {
  cards: number[];
}

// full unit (per-unit file).
export interface Unit {
  id: number;
  name?: string | null;
  name_en?: string | null;      // wiki short name (page title)
  name_full_en?: string | null; // full in-game title, EN
  npc?: boolean;        // NPC / test / fodder card (not a real playable unit)
  prince?: boolean;     // member of the Prince title group
  art_tiers?: number[]; // which awakening art tiers have a local art file
  anims?: string[];     // exported battle-sprite animation names (pose[_set])
  rarity: string;
  rarity_id: number;
  gender?: string | number;
  magic_resistance?: number;
  sell_price?: number;
  trade_point?: number;
  acquisition?: "gacha_paid" | "event"; // Platinum / Black only
  build_exp?: number;
  race?: string | null;
  race_id?: number | null;
  big_race?: string | null;
  big_race_id?: number | null;
  identity_tags?: string[];
  faction?: string | null;
  genus?: string | null;
  // in-game filter position: melee/ranged from the base class, "omni" when any
  // tier can deploy in either spot, "anywhere" for avatar units (ability 353)
  position?: "melee" | "ranged" | "omni" | "anywhere" | null;
  release_year?: number | null;
  implementation_date?: string | null; // YYYY-MM-DD
  artist?: string | null;
  skins?: Skin[];
  affection_bonuses?: AffectionBonus[];
  classes: UnitClass[];
  skills: {
    base?: UnitSkill | null;
    class_evolved?: UnitSkill | null;
    awakened?: UnitSkill | null;
  };
  abilities: {
    default?: UnitAbility | null;
    awakened?: UnitAbility | null;
    awaken_ability_level?: number | null;
  };
  specials?: UnitSpecial[];
  formation_exclusion?: FormationExclusion;
  dot_id: number;
}

// CfgProhibitConfig.atb: which cards may not share a team. A standalone table,
// NOT an influence -- a restricted unit has nothing in its ability rows for it
// (ability influence 148 is the separate same-CLASS restriction).
export interface FormationExclusion {
  one_per_team: boolean;              // the card may appear at most once
  cards: {                            // other cards it may not be fielded with
    id: number;
    name?: string | null;
    name_en?: string | null;
  }[];
}

// JP term -> units whose skill/ability conditions mention it, split by
// whether the mention is an ally condition ("unit") or inside an IsEnemy*
// predicate ("enemy" -- same word, enemy race/element namespace).
export interface TagMention {
  unit: number;
  name?: string | null;
  slot: string;
  kind: "skill" | "ability" | "class";
  source_id?: number;
  source_name?: string | null;
  source_name_en?: string | null;
  effect?: string | null;
}
export type TagMentions = Record<string, { unit?: TagMention[]; enemy?: TagMention[] }>;

// artist_links.json: artist credit -> profile links (Twitter / pixiv / site)
export type ArtistLinks = Record<string, { label: string; url: string }[]>;

// one row of data/buff_index.json (units' valued influence rows, for /buffs).
export interface BuffRow {
  u: number;            // unit id
  n?: string | null;    // unit name
  stat: string;         // stat key (HP/ATK/...) or effect category (MAKAI/...)
  ns: "skill" | "ability" | "special" | "class";
  t: number;            // influence type id
  v: number;            // ranking value = the buff's CAP (max achievable)
  p?: (number | null)[] | null; // raw params (skill: mul/mul2/mul3/add)
  s: string;            // slot description
  tgt?: string | number | null; // resolved target
  fl?: 1;               // flat value (not percent)
  mod?: string[];       // same-unit modifier ids folded into v
  // value kind: effect rows carry pct/flag/flat/sec; "share" marks a buff
  // whose value is a percent of the SOURCE unit's own stat (Dancer bonus)
  vk?: "pct" | "flag" | "flat" | "sec" | "share" | "mul" | "cost" | "to" | "up" | "ups" | "times";
  cond?: string;
  // raw expressions: x = which units the row applies to (evaluated per
  // target), ax = the owner-side activation gate, tr = the script narrowing
  // the target (shown humanized next to it); cond on effect rows is raw too
  x?: string;
  ax?: string;
  tr?: string;
  // functional group override: ability 13/70 (ATK) and 14/71 (DEF) split by
  // their OWN invoke into "sortie_atk"/"deploy_atk"/"sortie_def"/
  // "deploy_def"; 223/224 (War God Blessing ATK/DEF) get their own
  // "war_god_blessing_atk"/"war_god_blessing_def" group instead, a separate
  // mechanic from Sortie/Deployment buffs. Rows without this stay grouped
  // by ns:t as before. Bard ability 304-307 groups also include Param 4,
  // their non-stacking ID (1 = normal Bard, 2 = Bard-like token).
  // Flat aura abilities 194-196 likewise use Param 4 as their stack ID.
  grp?: string;
  // Engine comparison key when it is not the displayed effect value. For
  // on-hit debuffs this is duration in frames.
  selection_priority?: number;
}

// influence_type id -> label (skill/ability namespaces are separate).
export interface UnitInfluenceLabel {
  name?: string | null;
  verified?: boolean;
  // manually marked (test unit / synthesis fodder / NPC-only / token-only /
  // no data): deliberately not labeled, note carries the mark's context.
  marker?: boolean;
  // value template ({pN} = ParamN, filled by fillLabel): "+{p1}%" = increase
  // by, "→ {p1}%" = set/raise/reduce TO.
  tpl?: string;
  note?: string;
  // no known player-facing effect (internal mechanism, or no observed
  // effect) -- hide the row from the UI by default.
  hidden?: boolean;
}
export interface UnitInfluenceLabels {
  skill: Record<string, UnitInfluenceLabel>;
  ability: Record<string, UnitInfluenceLabel>;
}

// slim units-list index entry.
// List-page entry: every top-level field of the full unit record EXCEPT
// skills/abilities/classes' full nested bodies (kept out to keep the list
// index small -- they're already complete in the per-unit detail file).
// Every field is emitted even if unused today, so a new filter can just
// read whatever's already present instead of needing another
// export_units.py edit.
export interface UnitIndexEntry {
  id: number;
  name?: string | null;
  name_en?: string | null;
  class_names?: string[];   // every class-tier JP name (for class filtering)
  tags?: string[];      // identity + genus + faction + race + gender + rarity
  faction?: string | null;
  faction_id?: number | null;
  npc?: boolean;
  prince?: boolean;
  support?: boolean;
  crossover?: string;
  trade?: { item: string | null; item_id: string; shop: string; price: number }[];
  skins?: Skin[];
  acquisition?: "gacha_paid" | "event";
  anniversary?: string[];  // anniversary selection tickets listing the card ("13", "12.5", ...)
  summon?: ("standard" | "empire" | "hero" | "seasonal" | "collab" | "paid")[];
  art_tiers?: number[];
  rarity: string;
  rarity_id: number;
  gender?: string | number;
  race?: string | null;
  race_id?: number | null;
  big_race?: string | null;
  big_race_id?: number | null;
  identity_tags?: string[];
  identity_ids?: number[];
  genus?: string | null;
  genus_id?: number | null;
  position?: "melee" | "ranged" | "omni" | "anywhere" | null;
  release_year?: number | null;
  implementation_date?: string | null;
  artist?: string | null;
  magic_resistance?: number | null;
  sell_price?: number | null;
  trade_point?: number | null;
  build_exp?: number | null;
  hall_of_fame?: boolean;
  aw2_branches?: number;
  affection_bonuses?: AffectionBonus[];
  specials?: UnitSpecial[];
  class?: string | null;
  base_class_id?: number | null;
  ranged?: boolean | null;
  cost_min?: number | null;
  hp?: number | null;
  atk?: number | null;
  def?: number | null;
  dot_id: number;
  // distinct skill / ability influence-type ids the unit carries anywhere
  // (skill stages, linked/default/awakened abilities, class attributes).
  s_inf?: number[];
  a_inf?: number[];
  aw_ab?: boolean;      // has an awakened ability (it replaces the default one)
  // per class tier: [class_id, BlockNum, BattleStyle, has tokens] (deploy restrictions)
  tiers?: [number | null, number | null, number | null, boolean][] | null;
  faction_res_id?: number | null; // PlayerAssignType _ResID = CRC32 of the faction's internal name
  formation_exclusion?: FormationExclusion;
}

// ---------------------------------------------------------------- weather
// data/weather.json (python/aigis/weather.py). One record per weather with
// its raw WeatherConfig entries; `param`/`add` apply as
// `new = old * param / 100 + add`, and a missing (target, effect) pair means
// 100/0 = no change. Labels for target/effect/specialty live in the page.
export interface WeatherRow {
  target: number; // 1 = enemy side, 2 = ally side
  effect: number; // 1/5 speed, 2 range, 3 UP-recovery interval, 4 ATK
  param: number;
  add: number;
}
export interface WeatherEntry {
  id: number;
  name: string | null;
  specialty: number[]; // resist categories (UnitSpecialty 1/2/3)
  effect_id: number; // visual effect id
  rows: WeatherRow[];
}
export interface WeatherSource {
  unit: number;
  unit_name?: string | null;
  unit_name_en?: string | null;
  skill?: string | null;
  skill_en?: string | null;
  weather: string;
}
// an in-game help page (UiText.atb) about one weather
export interface WeatherHelp {
  title: string; // 悪天候：<name> / 天候：<name>
  name: string;
  text: string; // bullet lines, newline-separated
  weathers: string[]; // CfgNames the help page belongs to (may be empty)
  match?: "data" | "effect" | null; // paired by the game's tables, or by icon and effects
}
export interface WeatherData {
  weathers: WeatherEntry[];
  sources: WeatherSource[];
  help?: WeatherHelp[];
}

// /story: out-of-battle event scenes (data/story/*.json, export_story.py)
export interface StoryGroupEntry {
  id: string;
  title: string;
  category: string;
  mission_id?: number;
  scenes: number;
  battle: number;
  past: boolean;
  shard: number;
}

export interface StoryIndex {
  stage: [number, number];
  groups: StoryGroupEntry[];
}

// One text row; `w` = the on-screen speaker ("u<cardId>" unit, "e<id>" event character)
export interface StoryLine {
  n: string;
  t: string;
  w?: string;
}

export interface StoryBg {
  src: string | null;
  x: number;
  y: number;
  s: number;
}

// A character on screen: `r` image ref, x/y in stage pixels, `h` height in stage
// pixels at scale 100, `s` scale %, `a` anchor (c centre, b centre-bottom), `o` script object
export interface StoryChara {
  r: string;
  x: number;
  y: number;
  h: number;
  s: number;
  a: "c" | "b";
  o: string;
}

// The screen while line `l` shows; `k` black screen, `f` faded to black since the last page
export interface StoryPage {
  l: number;
  bg: StoryBg | null;
  c: StoryChara[];
  k?: 1;
  f?: 1;
}

export interface StoryScene {
  key: string;
  title: string;
  card?: number;
  lines: StoryLine[];
  pages: StoryPage[];
}

export interface StoryQuest {
  quest_id: number;
  name: string;
  stage: boolean;
  battle: number;
  scenes: StoryScene[];
}

export interface StoryGroup extends StoryGroupEntry {
  intro: StoryScene[];
  quests: StoryQuest[];
  story_talk_quest: number | null;
}
