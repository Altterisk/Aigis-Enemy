// Search syntax help for the unit list's query box, the query as it was read, and its errors.
import { QueryStatus, QuerySyntax, type QueryReading } from "@altterisk/game-hub";
import { useL } from "./i18n";

const ROWS: [string, string, string][] = [
  ["dragon", "Name, id or class contains the word", "名前・ID・クラスに含む"],
  ["r:black  r>=plat", "Rarity (iron … black); compare with > >= < <=", "レア度 (比較も可)"],
  ["c:dancer", "Class (English or Japanese)", "クラス (英語・日本語)"],
  ["t:dragon", "Tag: race, affiliation, attribute, season", "タグ: 種族・所属・属性・季節"],
  ["pos:ranged  g:f", "Position (melee, ranged, omni, anywhere), gender", "配置・性別"],
  ["year:2026  date>=2026-11", "Release year / date", "実装年・実装日"],
  ["cost<=10  atk>1500", "Deploy cost, HP / ATK / DEF", "コスト・HP・攻撃・防御"],
  ["get:standard  get:event", "Summon pool (standard, seasonal, empire, hero, collab, paid) or event unit", "召喚対象・イベント"],
  ["is:hero  is:collab  is:aw2", "Hero, support, collab, second awakening, trade", "英傑・サポート・コラボ・第二覚醒など"],
  ["buff:atk  buff:cost", "Has the effect (atk, def, hp, mr, range, cost, cdr, atkdown, stealth, revive, timestop…)", "その効果を持つ"],
  ["buff:atk>=20", "Effect amount: % increase (x1.3 counts as 30), or the flat value", "効果量 (x1.3は30として比較)"],
  ["skill:atk  ability:atk", "Only from skills / only abilities and class traits", "スキルのみ・アビリティのみ"],
  ["self:atk  team:atk", "Only on itself / only on other units", "自身のみ・味方のみ"],
  ["o:\"skill cooldown\"", "Skill / ability / class text contains (English or Japanese)", "スキル・アビリティ・クラス説明文に含む"],
  ["-t:dragon  (a or b)", "\"-\" excludes, \"or\" and brackets combine; terms are joined by AND. A keyword that can't be read is shown and ignored", "「-」で除外、「or」と括弧で組み合わせ。読めないキーワードは表示して無視します"],
];

const EXAMPLES = ["buff:atk buff:cost year:2026", "r:black t:dragon -buff:makai", "team:atk>=20 c:dancer", "o:\"skill cooldown\" is:collab"];

export function QueryHelp({ query, loading, onPick }: { query: QueryReading; loading: boolean; onPick: (q: string) => void }) {
  const L = useL();
  return (
    <>
      <QueryStatus query={query} loading={loading}
        labels={{ searchingFor: L("Searching for:", "検索条件:"), ignored: L("(ignored)", "(無視しました)"), loading: L("Loading search data…", "検索データを読み込み中…") }} />
      <QuerySyntax rows={ROWS.map(([code, en, ja]) => ({ code, text: L(en, ja) }))} examples={EXAMPLES} onPick={onPick}
        labels={{ summary: L("Search syntax", "検索構文"), examples: L("Examples:", "例:") }} />
    </>
  );
}
