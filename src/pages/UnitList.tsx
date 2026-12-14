import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useUnits, useUnitInfluenceLabels, useLocalisation, useEventInfo, loadJSONFile, tagName } from "../data";
import { canDeploy, deployExpression } from "../deployRule";
import { UnitIndexTile } from "../unitTile";
import { UnitImage } from "../components";
import { CheckboxGroup, ChipSearch, EmptyState, FilterChip, FilterPanel, FilterRow, ListToolbar, Pager, SearchBox, UnitGrid, useListContext } from "@altterisk/game-hub";
import { useNow } from "@altterisk/game-hub/time";
import { useUiStore } from "../store";
import type { BuffRow, Stage, UnitIndexEntry, UnitInfluenceLabel, TagMentions } from "../types";
import { compileQuery } from "@altterisk/game-hub";
import { BUFF_FIELDS, TEXT_FIELDS, unitQuerySpec } from "../unitQuery";
import { QueryHelp } from "../queryHelp";
import { altName, gameName, rarityName, useHubLabels, useL, useLang } from "../i18n";
import { acquisitionOpts, baseRarity, genderOpts, annivLabels, hasTrait, inAnniversary, inSummon, positionOpts, summonOpts, traitOpts, unitFilterOptions, useBondQuestIds } from "../unitFilters";

const PAGE = 60;

// dropdown text for an influence id: "12 — Block" when labeled, else raw id.
function influenceOption(
  id: number,
  labels?: Record<string, UnitInfluenceLabel>
): string {
  const lab = labels?.[String(id)];
  return lab?.name ? `${id} — ${lab.name}` : `influence ${id}`;
}

// a stage name without its %c[rrggbb] colour codes
const plainName = (s: string) => s.replace(/%c\[[0-9a-fA-F]{6}\]/g, "");

/** The unit list's saved order, read by the unit pages for previous / next. */
export const UNIT_LIST_KEY = "units";

export default function UnitList() {
  const { loading, units } = useUnits();
  const influenceLabels = useUnitInfluenceLabels();
  const loc = useLocalisation();
  const L = useL();
  const hub = useHubLabels();
  // ALL filter/search/page state lives in the URL: a plain useState resets
  // on remount, so browser back/forward would otherwise drop the previous
  // view; a URL param survives since it's part of the history entry.
  const [params, setParams] = useSearchParams();

  const q = params.get("q") || "";
  const cls = params.get("cls") || "";
  const sInf = params.get("sInf") || "";
  const aInf = params.get("aInf") || "";
  const showNpc = params.get("npc") === "1";
  const page = Number(params.get("page") || "0");
  // class / tag filters arrive as query params from clickable links on the
  // detail pages (?class=<JP name> / ?tag=<JP tag>).
  const classFilter = params.get("class") || "";
  const tagFilter = params.get("tag") || "";
  // ?stage=<quest id>: only the cards that stage's deploy restriction allows
  // (linked from the stage page)
  const stageId = params.get("stage") || "";
  const [ruleStage, setRuleStage] = useState<Stage | null>(null);
  useEffect(() => {
    setRuleStage(null);
    if (!stageId) return;
    let alive = true;
    loadJSONFile<Stage>(`stage/${stageId}`).then((st) => { if (alive) setRuleStage(st); }).catch(() => {});
    return () => { alive = false; };
  }, [stageId]);
  const rule = stageId ? deployExpression(ruleStage) : null;
  const eventInfo = useEventInfo();
  const lang = useLang();
  // cards the stage's rule cannot be decided for from the data (left out of the list)
  const ruleUnknown = useMemo(
    () => (rule && units ? units.filter((u) => !u.npc && !u.prince && canDeploy(rule, u) === null).length : 0),
    [rule, units]);

  const csv = (key: string): string[] => {
    const v = params.get(key);
    return v ? v.split(",").filter(Boolean) : [];
  };
  const rarityF = csv("rarity");
  const positionF = csv("position");
  const genderF = csv("gender");
  const factionF = csv("faction");
  const raceF = csv("race");
  const attrF = csv("attr");
  const seasonF = csv("season");
  const yearF = csv("year");
  const acqF = csv("acq");
  const summonF = csv("summon");
  const annivF = csv("anniv");
  const traitF = csv("trait");
  // buff rows and search text load only once a query uses them
  const [buffs, setBuffs] = useState<Map<number, BuffRow[]> | null>(null);
  const [searchText, setSearchText] = useState<Record<string, string> | null>(null);
  const bondQuest = useBondQuestIds(traitF.includes("third_scene") || /\bis[:=]\s*(bond|third)/i.test(q));
  const query = useMemo(
    () => compileQuery(q, unitQuerySpec(units || [], { loc, buffs, text: searchText, bondQuest })),
    [q, units, loc, buffs, searchText, bondQuest, lang]);
  const needs = useMemo(() => ({
    buffs: BUFF_FIELDS.some((k) => query.fields.has(k)),
    text: TEXT_FIELDS.some((k) => query.fields.has(k)),
  }), [query]);
  useEffect(() => {
    if (needs.buffs && !buffs) {
      loadJSONFile<BuffRow[]>("buff_index").then((rows) => {
        const m = new Map<number, BuffRow[]>();
        rows.forEach((r) => { const l = m.get(r.u); if (l) l.push(r); else m.set(r.u, [r]); });
        setBuffs(m);
      }).catch(() => setBuffs(new Map()));
    }
    if (needs.text && !searchText) {
      loadJSONFile<Record<string, string>>("search_text").then(setSearchText).catch(() => setSearchText({}));
    }
  }, [needs, buffs, searchText]);
  const queryLoading = (needs.buffs && !buffs) || (needs.text && !searchText);

  // sets one param; any filter/search change also resets pagination (an
  // old page number could be out of range otherwise). ?page= is 0-based.
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: true });
  };
  const toggleCsv = (key: string, list: string[], value: string) => {
    const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
    setParam(key, next.join(","));
  };

  const [mentions, setMentions] = useState<TagMentions | null>(null);
  // "skills/abilities that mention this tag" only makes sense for a single
  // concrete value -- the legacy ?tag= link, or a checkbox category with
  // exactly one box checked (faction/race/attr/season all key the same
  // mentions table as the old single-value tag filter did).
  const singleton = (list: string[]): string => (list.length === 1 ? list[0] : "");
  const mentionTag = tagFilter || singleton(factionF) || singleton(raceF)
    || singleton(attrF) || singleton(seasonF);
  // panel open/closed is a UI preference, not filter data -- lives in the
  // Zustand store (not the URL) so it survives navigation without
  // cluttering the shareable link.
  const showFilters = useUiStore((s) => s.unitFiltersOpen);
  const setShowFilters = useUiStore((s) => s.setUnitFiltersOpen);

  // "skills/abilities that mention this tag" list (single concrete tag only)
  useEffect(() => {
    if (mentionTag && !mentions) {
      loadJSONFile<TagMentions>("tag_mentions").then(setMentions).catch(() => setMentions({}));
    }
  }, [mentionTag, mentions]);

  const princeCount = useMemo(
    () => (units || []).filter((u) => u.prince).length,
    [units]
  );

  // every skill / ability influence id in use across the index.
  const { sInfOpts, aInfOpts } = useMemo(() => {
    const s = new Set<number>();
    const a = new Set<number>();
    (units || []).forEach((u) => {
      (u.s_inf || []).forEach((i) => s.add(i));
      (u.a_inf || []).forEach((i) => a.add(i));
    });
    const num = (x: number, y: number) => x - y;
    return { sInfOpts: [...s].sort(num), aInfOpts: [...a].sort(num) };
  }, [units]);

  // base classes in use (existing single-select dropdown, unaffected by
  // the new checkbox categories below).
  const classOpts = useMemo(() => {
    const c = new Set<string>();
    (units || []).forEach((u) => {
      if (!u.npc && u.class_names?.[0]) c.add(u.class_names[0]);
    });
    return [...c].sort();
  }, [units]);

  // distinct values in use for every checkbox category, translated where a
  // localisation entry exists. Rarity/Position/Gender have a small fixed
  // vocabulary; the rest are whatever the data actually contains (no
  // hand-maintained list to fall out of sync with new units).
  const {
    rarityOpts, factionOpts, raceOpts, attrOpts, seasonOpts, yearOpts, annivOpts,
  } = useMemo(() => unitFilterOptions(units, loc), [units, loc]);

  const filtered = useMemo(() => {
    if (!units) return [] as UnitIndexEntry[];
    const hasQuery = query.label !== "";
    // a plain-word query is a name search, which also finds NPC cards
    const plainQuery = hasQuery && query.fields.size === 0;
    const sInfN = sInf ? Number(sInf) : null;
    const aInfN = aInf ? Number(aInf) : null;
    const anyExplicit = Boolean(plainQuery || classFilter || tagFilter);
    return units.filter((u) => {
      if (!showNpc && u.npc && !anyExplicit) return false;
      // the Prince and his title cards live on /prince
      if (u.prince) return false;
      if (classFilter && !(u.class_names || []).includes(classFilter)) return false;
      if (tagFilter && !(u.tags || []).includes(tagFilter)) return false;
      if (stageId && !(rule && canDeploy(rule, u) === true)) return false;
      if (cls && !(u.class_names || []).includes(cls)) return false;
      if (rarityF.length && !rarityF.includes(baseRarity(u.rarity))) return false;
      if (positionF.length && !positionF.includes(u.position || "")) return false;
      if (genderF.length && !genderF.includes(String(u.gender))) return false;
      if (factionF.length && !(u.faction && factionF.includes(u.faction))) return false;
      if (raceF.length && !(u.race && raceF.includes(u.race))) return false;
      if (attrF.length && !(u.identity_tags || []).some((t) => attrF.includes(t))) return false;
      if (seasonF.length && !(u.genus && seasonF.includes(u.genus))) return false;
      if (yearF.length && !(u.release_year && yearF.includes(String(u.release_year)))) return false;
      if (acqF.length && !acqF.includes(u.acquisition || "")) return false;
      if (summonF.length && !inSummon(u, summonF)) return false;
      if (annivF.length && !inAnniversary(u, annivF)) return false;
      if (traitF.length && !traitF.every((t) => hasTrait(u, t, bondQuest))) return false;
      if (sInfN != null && !(u.s_inf || []).includes(sInfN)) return false;
      if (aInfN != null && !(u.a_inf || []).includes(aInfN)) return false;
      if (hasQuery && !query.test(u)) return false;
      return true;
    }).sort((a, b) =>
      // newest release first; a card can ship long after its id was assigned
      (b.implementation_date || "").localeCompare(a.implementation_date || "") || b.id - a.id);
  }, [
    units, query, sInf, aInf, cls, showNpc, classFilter, tagFilter, stageId, rule,
    rarityF, positionF, genderF, factionF, raceF, attrF, seasonF, yearF, acqF, summonF, annivF, traitF, bondQuest,
  ]);

  // the whole filtered order (every page), for previous / next on the unit pages
  const { pathname, search } = useLocation();
  const filteredIds = useMemo(() => filtered.map((u) => u.id), [filtered]);
  useListContext(UNIT_LIST_KEY, filteredIds, pathname + search, !loading && !!units);
  // the "New" ribbon needs the time, which is unknown until the page runs in a browser
  const now = useNow(3_600_000);

  // filters behind "More filters"; that section opens by itself while one of them is set
  const moreActive = genderF.length + factionF.length + raceF.length + attrF.length + seasonF.length + yearF.length
    + acqF.length + summonF.length + annivF.length + traitF.length + (sInf ? 1 : 0) + (aInf ? 1 : 0);
  const activeCount = rarityF.length + positionF.length + genderF.length + factionF.length
    + raceF.length + attrF.length + seasonF.length + yearF.length + acqF.length + summonF.length + annivF.length + traitF.length
    + (cls ? 1 : 0) + (sInf ? 1 : 0) + (aInf ? 1 : 0);
  const activeParams = [...new Set(params.keys())].filter((k) => k !== "page" && params.get(k)).length;
  const resetAll = () => setParams(new URLSearchParams(), { replace: true });

  if (loading) return <p className="loading">{L("Loading units…", "ユニットを読み込み中…")}</p>;

  const pages = Math.ceil(filtered.length / PAGE);
  const shown = filtered.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div>
      <div className="toolbar unit-toolbar">
        <ListToolbar
          search={<SearchBox value={q} onChange={(v) => setParam("q", v || null)} placeholder={L("Search: name, or e.g. buff:atk buff:cost year:2026", "検索: 名前、または buff:atk buff:cost year:2026 など")} clearLabel={hub.clearSearch} />}
          count={L("{n} units", "{n} ユニット", { n: filtered.length.toLocaleString() })}
          activeFilters={activeParams}
          onClearFilters={resetAll}
          labels={hub.toolbar}
          actions={(
            <FilterChip active={showNpc} onClick={() => setParam("npc", showNpc ? null : "1")}>
              {L("NPC / test / fodder", "NPC・テスト・素材")}
            </FilterChip>
          )}
        />
      </div>

      <QueryHelp query={query} loading={queryLoading} onPick={(v) => setParam("q", v)} />

      <FilterPanel open={showFilters} onToggle={() => setShowFilters(!showFilters)} activeCount={activeCount} phoneOnly={false} labels={hub.filters} more={{
        summary: [
          L("Skill influence", "スキル効果"), L("Ability influence", "アビリティ効果"), L("Gender", "性別"), L("Affiliation", "所属"),
          L("Race", "種族"), L("Attribute", "属性"), L("Season", "季節"), L("Release Year", "実装年"), L("Acquisition", "入手方法"), L("Summon pool", "召喚"),
          L("Anniversary selection ticket", "周年記念選択チケット"), L("Traits", "特徴"),
        ].join(", "),
        active: moreActive,
        content: (
          <>
            <FilterRow label={L("Skill influence", "スキル効果")}>
              <ChipSearch
                placeholder={L("Search skill influences", "スキル効果を検索")}
                options={sInfOpts.map((i) => ({ value: String(i), label: influenceOption(i, influenceLabels?.skill) }))}
                selected={sInf ? [sInf] : []}
                onToggle={(v) => setParam("sInf", v === sInf ? null : v)}
              />
            </FilterRow>
            <FilterRow label={L("Ability influence", "アビリティ効果")}>
              <ChipSearch
                placeholder={L("Search ability influences", "アビリティ効果を検索")}
                options={aInfOpts.map((i) => ({ value: String(i), label: influenceOption(i, influenceLabels?.ability) }))}
                selected={aInf ? [aInf] : []}
                onToggle={(v) => setParam("aInf", v === aInf ? null : v)}
              />
            </FilterRow>
            <CheckboxGroup title={L("Gender", "性別")} options={genderOpts(L)} selected={genderF} onToggle={(v) => toggleCsv("gender", genderF, v)} />
            <CheckboxGroup title={L("Affiliation", "所属")} options={factionOpts} selected={factionF} onToggle={(v) => toggleCsv("faction", factionF, v)} />
            <CheckboxGroup title={L("Race", "種族")} options={raceOpts} selected={raceF} onToggle={(v) => toggleCsv("race", raceF, v)} />
            <CheckboxGroup title={L("Attribute", "属性")} options={attrOpts} selected={attrF} onToggle={(v) => toggleCsv("attr", attrF, v)} />
            <CheckboxGroup title={L("Season", "季節")} options={seasonOpts} selected={seasonF} onToggle={(v) => toggleCsv("season", seasonF, v)} />
            <CheckboxGroup title={L("Release Year", "実装年")} options={yearOpts} selected={yearF} onToggle={(v) => toggleCsv("year", yearF, v)} />
            <CheckboxGroup title={L("Acquisition", "入手方法")} options={acquisitionOpts(L)} selected={acqF} onToggle={(v) => toggleCsv("acq", acqF, v)} />
            <CheckboxGroup title={L("Summon pool", "召喚")} options={summonOpts(L)} selected={summonF} onToggle={(v) => toggleCsv("summon", summonF, v)} />
            <CheckboxGroup title={L("Anniversary selection ticket", "周年記念選択チケット")} options={annivLabels(annivOpts, L)} selected={annivF} onToggle={(v) => toggleCsv("anniv", annivF, v)} />
            <CheckboxGroup title={L("Traits", "特徴")} options={traitOpts(L)} selected={traitF} onToggle={(v) => toggleCsv("trait", traitF, v)} />
          </>
        ),
      }}>
        <FilterRow label={L("Class", "クラス")}>
          <ChipSearch
            placeholder={L("Search classes", "クラスを検索")}
            options={classOpts.map((c) => ({ value: c, label: loc?.classes[c] || c, text: `${loc?.classes[c] || ""} ${c}` }))}
            selected={cls ? [cls] : []}
            onToggle={(v) => setParam("cls", v === cls ? null : v)}
          />
        </FilterRow>
        <CheckboxGroup title={L("Rarity", "レア度")} options={rarityOpts} selected={rarityF} onToggle={(v) => toggleCsv("rarity", rarityF, v)} />
        <CheckboxGroup title={L("Position", "配置")} options={positionOpts(L)} selected={positionF} onToggle={(v) => toggleCsv("position", positionF, v)} />
        {activeCount > 0 && (
          <button
            className="filter-clear-btn"
            onClick={() => {
              const next = new URLSearchParams(params);
              ["cls", "sInf", "aInf", "rarity", "position", "gender", "faction", "race", "attr", "season", "year", "acq", "summon", "anniv", "trait", "page"]
                .forEach((k) => next.delete(k));
              setParams(next, { replace: true });
            }}
          >
            {L("clear all filters", "絞り込みをすべて解除")}
          </button>
        )}
      </FilterPanel>

      {(classFilter || tagFilter || stageId) && (
        <div className="active-filters">
          {classFilter && (
            <span className="filter-chip">
              {L("class", "クラス")}: {loc?.classes[classFilter] || classFilter}
              <button onClick={() => setParam("class", null)}>×</button>
            </span>
          )}
          {tagFilter && (
            <span className="filter-chip">
              {L("tag", "タグ")}: {loc?.tags[tagFilter] || loc?.races[tagFilter] || tagFilter}
              <button onClick={() => setParam("tag", null)}>×</button>
            </span>
          )}
          {stageId && (
            <span className="filter-chip">
              {L("can deploy on", "出撃可能")}:{" "}
              <Link to={`/stages/${stageId}`}>
                {ruleStage
                  ? [gameName(ruleStage.mission_id != null ? eventInfo?.[String(ruleStage.mission_id)]?.en : undefined, ruleStage.event, lang),
                    plainName(gameName(ruleStage.name_en, ruleStage.name, lang))].filter(Boolean).join(" ")
                  : `#${stageId}`}
              </Link>
              <button onClick={() => setParam("stage", null)}>×</button>
            </span>
          )}
          {stageId && ruleUnknown > 0 && (
            <span className="muted small">
              {L("{n} units can't be checked from the data and are not listed", "データから判定できない{n}ユニットは含まれません", { n: ruleUnknown })}
            </span>
          )}
        </div>
      )}

      {mentionTag && mentions && (["unit", "enemy"] as const).map((bucket) => {
        const list = mentions[mentionTag]?.[bucket] || [];
        if (list.length === 0) return null;
        const tagEn = loc?.tags[mentionTag] || loc?.races[mentionTag] || mentionTag;
        return (
          <details className="tag-mentions" key={bucket}>
            <summary>
              {L("{n} skills / abilities", "スキル・アビリティ {n}件", { n: list.length })}{" "}
              {bucket === "unit"
                ? L("condition on ally/unit tag {t}", "味方ユニットのタグ{t}が条件", { t: tagEn })
                : L("target ENEMIES tagged {t} (enemy race/element namespace)", "タグ{t}の敵が対象 (敵の種族・属性)", { t: tagEn })}
            </summary>
            <ul className="admin-examples">
              {list.map((m, i) => (
                <li key={i}>
                  <Link to={`/units/${m.unit}`}>#{m.unit} {m.name}</Link>
                  <span className="muted"> — {m.slot} ({m.kind})</span>
                </li>
              ))}
            </ul>
          </details>
        );
      })}

      <Pager page={page + 1} pages={pages} onPage={(p) => setParam("page", p > 1 ? String(p - 1) : null)} labels={hub.pager} />

      {shown.length === 0 && <EmptyState title={L("No units match these filters.", "条件に合うユニットがありません。")} hint={L("Change the search or clear the filters.", "検索条件を変えるか、絞り込みを解除してください。")} />}

      {princeCount > 0 && (
        <Link to="/prince" className="prince-list-link">
          <UnitImage kind="icon" id={1} className="unit-icon-mini" alt="" />
          <span>
            <strong>{L("Prince", "王子")}</strong>
            <span className="muted">{L(" — the Prince and his {n} title cards are on their own page", " — 王子と称号カード{n}枚は専用ページにあります", { n: princeCount - 1 })}</span>
          </span>
          <span aria-hidden="true" className="prince-list-arrow">→</span>
        </Link>
      )}

      <div className="aigis-unit-list-wrap">
        <UnitGrid density="icon" className="aigis-unit-list-grid">
          {shown.map((u) => (
            <UnitIndexTile key={u.id} u={u} compact now={now} />
          ))}
        </UnitGrid>
      </div>

      <Pager page={page + 1} pages={pages} onPage={(p) => setParam("page", p > 1 ? String(p - 1) : null)} labels={hub.pager} />
    </div>
  );
}
