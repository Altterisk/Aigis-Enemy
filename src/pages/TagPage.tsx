import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useUnits, useLocalisation, useTexts, loadJSONFile, tagName } from "../data";
import { Breadcrumbs, PageHeader, UnitGrid } from "@altterisk/game-hub";
import { ColorCodedText, UnitIconLink, routerLink } from "../components";
import { UnitIndexTile } from "../unitTile";
import { tagMeta } from "../meta";
import { usePageMeta } from "../usePageMeta";
import type { Localisation, TagMention, TagMentions, Texts } from "../types";
import { altName, gameName, rarityName, useL } from "../i18n";

const SOURCE_TYPES = [
  { kind: "skill", label: "Skills", ja: "スキル" },
  { kind: "ability", label: "Abilities", ja: "アビリティ" },
  { kind: "class", label: "Classes", ja: "クラス" },
] as const;

function MentionTable({ rows, kind, loc, texts }: {
  rows: TagMention[];
  kind: TagMention["kind"];
  loc: Localisation | null;
  texts: Texts;
}) {
  const L = useL();
  const translatedName = (row: TagMention) => {
    if (row.source_name_en && altName(row.source_name_en, row.source_name)) return row.source_name_en;
    if (row.source_name_en && !row.source_name) return row.source_name_en;
    if (!row.source_name) return row.slot;
    if (kind === "skill") return loc?.skills[row.source_name] || row.source_name;
    if (kind === "ability") return loc?.abilities[row.source_name] || row.source_name;
    return loc?.classes[row.source_name] || row.source_name;
  };
  const translatedEffect = (row: TagMention) => {
    if (!row.effect) return undefined;
    if (kind === "skill") return texts.skill_texts[row.effect];
    if (kind === "ability") return texts.ability_texts[row.effect];
    return texts.class_texts[row.effect];
  };
  return (
    <table className="grid tag-effect-table">
      <thead><tr><th>{L("Name", "名前")}</th><th>{L("Effect", "効果")}</th><th>{L("Owner unit", "所持ユニット")}</th></tr></thead>
      <tbody>
        {rows.map((row, index) => {
          const sourceName = translatedName(row);
          const effectEn = translatedEffect(row);
          return (
            <tr key={`${row.unit}-${row.slot}-${index}`}>
              <td>
                {sourceName}
                {row.source_name && sourceName !== row.source_name && (
                  <div className="muted small">{row.source_name}</div>
                )}
                {row.source_id && <span className="muted small"> #{row.source_id}</span>}
                <div className="muted small">{row.slot}</div>
              </td>
              <td className="tag-effect-text">
                {row.effect ? (
                  <>
                    {effectEn && <div title="machine translated / 機械翻訳">{effectEn}</div>}
                    <div className={effectEn ? "muted small" : undefined}>
                      <ColorCodedText text={row.effect} />
                    </div>
                  </>
                ) : <span className="muted">-</span>}
              </td>
              <td><UnitIconLink id={row.unit} name={row.name} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// /tags/:tag -- one page per JP tag (faction / race / big-race / attribute /
// season): every unit carrying the tag, plus detailed tables for every
// skill, ability, and class whose condition mentions it.
export default function TagPage() {
  const { tag = "" } = useParams();
  const { loading, units } = useUnits();
  const loc = useLocalisation();
  const texts = useTexts();
  const [mentions, setMentions] = useState<TagMentions | null>(null);
  const L = useL();

  useEffect(() => {
    loadJSONFile<TagMentions>("tag_mentions").then(setMentions).catch(() => setMentions({}));
  }, []);

  const tagEn = loc?.tags[tag] || loc?.races[tag] || tag;
  usePageMeta(tagMeta(tag, tagEn));
  if (loading) return <p className="loading">{L("Loading units…", "ユニットを読み込み中…")}</p>;

  const carriers = (units || []).filter(
    (u) => (u.tags || []).includes(tag) && !(u.prince && u.id !== 1)
  );

  return (
    <div>
      <Breadcrumbs
        renderLink={routerLink}
        items={[{ label: L("Units", "ユニット"), href: "/units" }, { label: tagEn }]}
      />
      <PageHeader title={tagEn} subtitle={tagEn !== tag ? tag : undefined} />

      {mentions && (["unit", "enemy"] as const).map((bucket) => {
        const list = mentions[tag]?.[bucket] || [];
        if (list.length === 0) return null;
        return (
          <details className="tag-mentions" key={bucket} open>
            <summary>
              {L("{n} effects", "効果 {n} 件", { n: list.length })}{" "}
              {bucket === "unit"
                ? L("condition on ally/unit tag {t}", "味方ユニットのタグ{t}が条件", { t: tagEn })
                : L("target ENEMIES tagged {t} (enemy race/element namespace)", "タグ{t}の敵が対象 (敵の種族・属性)", { t: tagEn })}
            </summary>
            {SOURCE_TYPES.map(({ kind, label, ja }) => {
              const rows = list.filter((mention) => mention.kind === kind);
              if (!rows.length) return null;
              return (
                <details className="tag-effect-section" key={kind}>
                  <summary>{L(label, ja)} <span className="muted small">({rows.length})</span></summary>
                  <MentionTable rows={rows} kind={kind} loc={loc} texts={texts} />
                </details>
              );
            })}
          </details>
        );
      })}

      <p className="muted small">{L("{n} units with this tag", "このタグを持つユニット {n} 体", { n: carriers.length.toLocaleString() })}</p>
      <UnitGrid density="row">
        {carriers.map((u) => <UnitIndexTile key={u.id} u={u} />)}
      </UnitGrid>
    </div>
  );
}
