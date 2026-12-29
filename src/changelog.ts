// Hand-written account of the site's new features and new units (no fixes),
// newest first. `date` is a
// release's identity and the key the once-per-update popup remembers. A "unit"
// entry lists card ids; the page renders their names as links in the current
// language.
import { createSeenStore } from "@altterisk/game-hub/persist";

export type ChangeKind = "unit" | "feature";

export type Text = { en: string; ja: string };

export type ChangeEntry =
  | { kind: "unit"; units: number[] }
  | { kind: "feature"; text: Text };

export type Release = {
  date: string;
  title?: Text;
  entries: ChangeEntry[];
};

export const KIND_LABEL: Record<ChangeKind, Text> = {
  unit: { en: "New units", ja: "新ユニット" },
  feature: { en: "Feature", ja: "機能" },
};

export const RELEASES: Release[] = [
  {
    date: "2026-12-29",
    entries: [
      { kind: "unit", units: [2978, 2979, 2980, 2981, 2982, 2983] },
    ],
  },
  {
    date: "2026-12-24",
    entries: [
      { kind: "unit", units: [2972, 2973, 2974] },
    ],
  },
  {
    date: "2026-12-20",
    title: { en: "Skins", ja: "スキン" },
    entries: [
      { kind: "feature", text: {
        en: "Skins: a new Skins page lists every unit skin with its art, artist, skin-shop dates and the units that can wear it; unit pages with skins get a Skins tab.",
        ja: "スキン: 全スキンのイラスト・イラストレーター・スキンショップの販売期間・対象ユニットをまとめたスキンページを追加。スキンのあるユニットのページにスキンタブを追加しました。",
      } },
    ],
  },
  {
    date: "2026-12-17",
    entries: [
      { kind: "unit", units: [2967] },
    ],
  },
  {
    date: "2026-12-14",
    title: { en: "Units: acquisition", ja: "ユニット: 入手方法" },
    entries: [
      { kind: "feature", text: {
        en: "Units: Platinum and Black units can be filtered by acquisition (gacha / paid or event), and their unit pages show it in the summary box.",
        ja: "ユニット: プラチナ・ブラックを入手方法（召喚・有償／イベント）で絞り込めるようになり、ユニットページの概要欄にも表示されます。",
      } },
    ],
  },
  {
    date: "2026-12-12",
    title: { en: "Buffs: receiver gender and placement", ja: "バフ: 対象の性別と配置" },
    entries: [
      { kind: "feature", text: {
        en: "Buffs: the receiver conditions can be filtered by gender (female / male) and placement (melee / ranged), to find buffs aimed at those units.",
        ja: "バフ: 「対象の条件」を性別 (女性・男性) と配置 (近接・遠距離) で絞り込めるようになりました。",
      } },
    ],
  },
  {
    date: "2026-12-09",
    title: { en: "Japanese pages have their own address", ja: "日本語ページのアドレス" },
    entries: [
      { kind: "feature", text: {
        en: "The Japanese site now lives under /ja/ (for example /ja/units/2963), so a shared link opens in the language it was sent in.",
        ja: "日本語版は /ja/ 以下のアドレスになりました（例: /ja/units/2963）。共有したリンクは同じ言語で開きます。",
      } },
      { kind: "feature", text: {
        en: "On a first visit the site follows your browser's language; if it prefers the other one, a line under the bar offers to switch, once.",
        ja: "初回はブラウザの言語に合わせて表示します。別の言語が優先されている場合は、上部に一度だけ切り替えの案内が出ます。",
      } },
      { kind: "feature", text: {
        en: "Settings (the gear in the bar) holds the language, plus motion, high contrast and a switch to hide internal IDs; these apply on every hub site.",
        ja: "設定 (上部の歯車) に言語、アニメーション、ハイコントラスト、内部IDの表示切り替え。アニメーションなどの設定は他のハブサイトと共通です。",
      } },
      { kind: "feature", text: {
        en: "Unit list: Class, Rarity and Position come first; the other filters are under More filters, which opens by itself when one of them is set.",
        ja: "ユニット一覧: クラス・レア度・配置を先に表示し、他の絞り込みは「その他の絞り込み」にまとめました (使用中は自動で開きます)。",
      } },
      { kind: "feature", text: {
        en: "A unit opened from the unit list has Previous / Next (and the ← → keys) through that list in its order, and a way back to where you left it.",
        ja: "一覧から開いたユニットページに「前へ・次へ」(← → キー) と一覧へ戻るリンク。一覧の並び順のまま移動できます。",
      } },
      { kind: "feature", text: {
        en: "Units released in the last 14 days carry a New ribbon in the unit list, and the menu marks updates you have not read.",
        ja: "実装から14日以内のユニットに「新着」リボン。未読の更新があるとメニューに印が付きます。",
      } },
      { kind: "feature", text: {
        en: "Rate-up banners on the home page show a bar of the time left.",
        ja: "ホームのピックアップに残り時間のバーを表示。",
      } },
      { kind: "feature", text: {
        en: "English titles use a serif typeface, and the game's art sits faintly under the top of each page (off with High contrast).",
        ja: "各ページの上部にゲームの絵をうっすら表示します (ハイコントラストではオフ)。",
      } },
    ],
  },
  {
    date: "2026-12-04",
    title: { en: "DPS: possession buffs and War God Blessings", ja: "DPS計算機: 所持効果と戦神の加護" },
    entries: [
      { kind: "feature", text: {
        en: "DPS calculator: tick the units in your 1st barrack (possession ATK buffs, e.g. Maize (Black)) and the War God Blessings you have. Units owned on the Collection page start ticked, and a Black Hero replaces its Platinum version. Only the ones that can reach the selected unit are listed; unit names link to their pages. Blessings count ATK, on-hit damage, true-damage chance, enemy DEF / MR down, enemy damage taken and post-attack delay.",
        ja: "DPS計算機: 第一兵舎にいるユニット（所持効果の攻撃力バフ。例: 時を手繰る者マイズ）と所持している戦神の加護を選べるようになりました。コレクションで所持にしたユニットは最初からチェックされ、ブラックの英傑は同じプラチナ版を上書きします。選んだユニットに届くものだけを表示し、ユニット名からユニットページへ移動できます。戦神の加護は攻撃力・攻撃時のダメージ・貫通確率・敵の防御力/魔法耐性低下・敵の被ダメージ・攻撃後の待ち時間に対応。",
      } },
    ],
  },
  {
    date: "2026-12-03",
    title: { en: "New home page, side navigation, quick search and hover cards", ja: "新しいホーム・サイドナビ・クイック検索・ホバーカード" },
    entries: [
      { kind: "unit", units: [2960, 2961, 2962, 2963] },
      { kind: "feature", text: {
        en: "Home: a new header with game art and the newest rate-up unit, and every section as a card with its own picture (the current events, banners and featured units).",
        ja: "ホーム: ゲームの背景と最新ピックアップユニットを使った新しいヘッダー。各セクションを、開催中のイベント・バナー・注目ユニットの画像付きカードで表示。",
      } },
      { kind: "feature", text: {
        en: "On wide screens the sections are a sidebar on the left (Home, Database, Tools, Site); it collapses to icons. Quick search (Ctrl+K or /) finds units, events and pages by English or Japanese name; an event opens with all its stages. Hovering a unit or enemy link shows a small card with its main facts, so the unit list now shows icons and names only.",
        ja: "広い画面ではセクションを左のサイドバーに表示（ホーム・データベース・ツール・サイト）。アイコンのみに折りたためます。クイック検索（Ctrl+K または /）でユニット・イベント・ページを英語名・日本語名で検索（イベントは全ステージを表示）。ユニットや敵のリンクにカーソルを合わせると主な情報をカードで表示するため、ユニット一覧はアイコンと名前のみの表示になりました。",
      } },
      { kind: "feature", text: {
        en: "Units: the search box takes search keywords, e.g. buff:atk buff:cost year:2026 for units that raise ATK and cut deploy cost released in 2026. Rarity, class, tag, release date, summon pool, stats, effects and their amounts (buff:atk>=20), skill and ability text (o:\"...\"), with - to exclude and or / brackets to combine. \"Search syntax\" under the box lists every keyword, and the site search (Ctrl+K) lists the matching units right in its popup.",
        ja: "ユニット一覧: 検索欄でキーワード検索ができるようになりました（例: buff:atk buff:cost year:2026 で、攻撃力上昇とコスト減少を持つ2026年実装のユニット）。レア度・クラス・タグ・実装日・召喚対象・ステータス・効果と効果量（buff:atk>=20）・スキル/アビリティの説明文（o:\"...\"）に対応し、「-」で除外、or と括弧で組み合わせられます。検索欄の下の「検索構文」に一覧があり、サイト内検索 (Ctrl+K) のポップアップにも一致するユニットを表示します。",
      } },
      { kind: "feature", text: {
        en: "Buffs and unit pages show each ability buff's stack key: the same effect with the same key does not stack, different keys do. Each buff type on the Buffs page says whether most of its units share a key.",
        ja: "バフランキングとユニットページに、アビリティのバフのスタックキーを表示。同じ効果で同じキーのものは重複せず、キーが異なれば重複します。バフランキングでは種類ごとに、大半のユニットがキーを共有しているかを表示。",
      } },
    ],
  },
  {
    date: "2026-12-01",
    title: { en: "Summon pool and anniversary ticket filters", ja: "召喚対象・周年チケットフィルター" },
    entries: [
      { kind: "feature", text: {
        en: "Units: new Summon pool filter: Standard, Seasonal, White Empire, Hero, Collab, and Paid / not in a pool. Standard, White Empire and Hero follow the game's newest summon ticket pools, so new units appear as soon as they join a pool. Also an Anniversary selection ticket filter by year (4th to 13th).",
        ja: "ユニット一覧: 召喚対象フィルターを追加（通常・季節限定・白の帝国・英傑・コラボ・有償/召喚対象外）。通常・白の帝国・英傑はゲーム内の最新の召喚チケット排出対象に基づくため、新ユニットも追加され次第反映されます。周年記念選択チケット（4周年〜13周年）の対象で絞り込むフィルターも追加。",
      } },
    ],
  },
  {
    date: "2026-11-28",
    title: { en: "English stage names", ja: "ステージ名の英語表示" },
    entries: [
      { kind: "feature", text: {
        en: "Stages: English machine translation of stage names and descriptions; the stage page keeps the Japanese description underneath, and the stage search also finds English names (more stages are added daily).",
        ja: "ステージ: ステージ名と説明文の英語機械翻訳を表示（英語モード。ステージページは日本語の説明文を併記、検索は英語名にも対応。順次追加）。",
      } },
      { kind: "feature", text: {
        en: "Tower of Evil Spirits: each floor links to the unit list filtered to exactly the units its deploy rule allows (faction, season, race, rarity, class, name letters or length, gender, vanguard, block count…).",
        ja: "悪霊の塔: 各階層から、出撃条件（所属・季節・種族・レア度・クラス・名前の文字や文字数・性別・近接・ブロック数など）を満たすユニットだけに絞ったユニット一覧へリンク。",
      } },
    ],
  },
  {
    date: "2026-11-27",
    title: { en: "Buff spots on stage maps", ja: "ステージマップの強化マス" },
    entries: [
      { kind: "feature", text: {
        en: "Stage maps: glowing buff spots get a green ring, and the key says what they give the unit placed there (e.g. Range ×1.55; HP +20000, ATK +1000).",
        ja: "ステージマップ: 光る強化マスを緑の輪で表示し、配置したユニットへの効果を凡例に記載（例: 射程 ×1.55、HP +20000・攻撃 +1000）。",
      } },
    ],
  },
  {
    date: "2026-11-26",
    title: { en: "Game update", ja: "ゲーム更新" },
    entries: [
      { kind: "unit", units: [2953, 2942] },
    ],
  },
  {
    date: "2026-11-25",
    title: { en: "Event names and dates", ja: "イベント名と開催日" },
    entries: [
      { kind: "feature", text: {
        en: "Story and stage dialogue: English machine translation of event dialogue, with the Japanese underneath (more events are added daily).",
        ja: "ストーリー・ステージの会話: イベント会話の英語機械翻訳を表示（英語モード、日本語を併記。順次追加）。",
      } },
      { kind: "feature", text: {
        en: "Stages: each event lists its stages as cards with the map, stamina, EXP, gold, start cost, max deploy, enemy count, stage modifiers, drops (amount per drop and how many enemies carry it) and the complete bonus.",
        ja: "ステージ: 各イベントのステージをカードで表示。マップ・スタミナ・経験値・ゴールド・初期コスト・出撃上限・敵数・ステージ効果・ドロップ（1回の数とドロップする敵の数）・コンプリートボーナス。",
      } },
      { kind: "feature", text: {
        en: "Stages: every event shows its English name and the dates of its first run, and the search finds events by their English or Japanese name.",
        ja: "ステージ: 各イベントに英語名と初開催の日付を表示。イベント名は日本語・英語どちらでも検索可能。",
      } },
      { kind: "feature", text: {
        en: "Stages: the Great Imperial War lists all of its corps together, and all of them count as open while the war is on.",
        ja: "ステージ: 帝国大戦の全陣を一覧にまとめ、開催中は過去の陣もすべて開催中として表示。",
      } },
    ],
  },
  {
    date: "2026-11-24",
    title: { en: "Buff categories and unit traits", ja: "バフ分類とユニットの特徴" },
    entries: [
      { kind: "feature", text: {
        en: "Buffs: Auto Skill, Assassination, Placement Type and Token Movement tabs — units that make other units auto-use their skill, assassination chance and its modifiers, omni placement and placement outside the normal spots, and tokens that move their owner's range circle, position or target.",
        ja: "バフ: スキル自動発動・暗殺・配置タイプ・トークンによる移動タブを追加。他ユニットのスキルを自動発動させるユニット、暗殺率とその補正、近接・遠距離両用配置と通常の配置マス以外への配置、本体の射程円・位置・攻撃対象を動かすトークン。",
      } },
      { kind: "feature", text: {
        en: "Buffs: Cost & UP tab (cost reduction from the sortie lineup, while deployed and from skills; starting UP and UP generation), Can't Be Reflected, Revive & Redeploy, Drops & Gold, and Possession (1st barrack) stat buffs ranked by value. Stealth now also lists lower targeting priority; Weather lists units whose skill generates a weather.",
        ja: "バフ: コスト・UPタブ (出撃メンバー・出撃中・スキルによるコスト減少、初期UPとUP生成)、反射・反撃無効、復活・再出撃、ドロップ・ゴールド、所持効果 (第一兵舎) のステータスバフを数値順に追加。隠密に狙われにくい効果、天候に天候を発生させるスキルを追加。",
      } },
      { kind: "feature", text: {
        en: "Weather: each weather shows the game's own help text.",
        ja: "天候: 各天候にゲーム内ヘルプの説明を表示。",
      } },
      { kind: "feature", text: {
        en: "Unit list: Traits filter — Hero, Support, Crossover, no second awakening, no 150% affection bonus, third scene (bond quest), trading post (rainbow, demonic, time, dark, merit and tower crystals).",
        ja: "ユニット一覧: 特徴で絞り込み — 英傑、サポート、コラボ、第二覚醒なし、好感度150%ボーナスなし、第3シーン (交流クエスト)、交換所 (虹水晶・魔水晶・刻水晶・闇水晶・武勲結晶・塔の結晶)。",
      } },
      { kind: "feature", text: {
        en: "Buffs: Placement & Tokens tab — deployment-spot buffs (Sanara's Geo tokens, Enju, Maou's Throne), deployment-spot units (Ivril's ship), tokens usable without deploying, automatic token deployment, alternative units, and effects that heal or reset other units' tokens.",
        ja: "バフ: 配置・トークンタブを追加。配置マスへのバフ (サナラのジオトークン、エンジュ、魔王の玉座)、配置マスになるユニット (イヴリールの船)、出撃せずに使えるトークン、トークンの自動配置、代替ユニット、他ユニットのトークンを回復・リセットする効果。",
      } },
    ],
  },
  {
    date: "2026-11-20",
    title: { en: "Buff filters and enemy phases", ja: "バフの絞り込みと敵のフェーズ表示" },
    entries: [
      { kind: "feature", text: {
        en: "Buffs: filter by who receives a buff (all allies, conditional, in range, self, tokens only, enemies) and by the unit giving it.",
        ja: "バフ: 効果を受ける対象 (味方全体、条件付き、射程内、自身、トークンのみ、敵) と、効果を与えるユニットで絞り込み可能に。",
      } },
      { kind: "feature", text: {
        en: "Enemies whose later forms keep the same HP are shown as phases of one enemy.",
        ja: "HPが変わらない形態変化を、一体の敵のフェーズとして表示。",
      } },
      { kind: "feature", text: {
        en: "Upcoming summon rotations are listed.",
        ja: "今後の召喚ローテーションを掲載。",
      } },
    ],
  },
  {
    date: "2026-11-19",
    title: { en: "Game update", ja: "ゲーム更新" },
    entries: [
      { kind: "unit", units: [2939, 2940, 2941, 2713] },
      { kind: "feature", text: {
        en: "\"Anywhere (designated tile)\" placement type in the unit filter, the collection and the unit page.",
        ja: "ユニット絞り込み・所持一覧・ユニット詳細に配置タイプ「指定地点」を追加。",
      } },
    ],
  },
  {
    date: "2026-11-18",
    title: { en: "Japanese and team builder", ja: "日本語表示と編成" },
    entries: [
      { kind: "feature", text: {
        en: "EN / 日本語 language toggle.",
        ja: "EN / 日本語の表示切り替え。",
      } },
      { kind: "feature", text: {
        en: "Team builder: a 15-unit formation within the stage's deploy limit, with the buffs each unit adds.",
        ja: "編成: ステージの出撃数内で15ユニットの編成を組み、各ユニットが与えるバフを確認。",
      } },
    ],
  },
  {
    date: "2026-11-17",
    title: { en: "Story", ja: "ストーリー" },
    entries: [
      { kind: "feature", text: {
        en: "Story page and scene player for event and story scenes outside battle.",
        ja: "ストーリーページと、戦闘外のイベント・ストーリーシーンの再生機能。",
      } },
    ],
  },
  {
    date: "2026-11-16",
    title: { en: "Stage maps, Prince, possession buffs", ja: "ステージマップ、王子、所持効果" },
    entries: [
      { kind: "feature", text: {
        en: "Stage Map tab: map art, melee and ranged spots, map changes during the battle, PNG download and copy.",
        ja: "ステージのマップタブ: マップ画像、近接・遠距離の配置マス、戦闘中のマップ変化、PNG保存・コピー。",
      } },
      { kind: "feature", text: {
        en: "Stage mission portal with advent kinds and history year tabs.",
        ja: "ミッション一覧に降臨の種類と年別の復刻タブ。",
      } },
      { kind: "feature", text: {
        en: "Prince page with every Prince title.",
        ja: "王子ページ (全称号)。",
      } },
      { kind: "feature", text: {
        en: "Unit page Possession buffs and War God Blessing tabs.",
        ja: "ユニット詳細に所持効果タブと戦神の加護タブ。",
      } },
      { kind: "feature", text: {
        en: "Unit tags in English; the unit list is sorted newest first.",
        ja: "ユニットタグの英語表記。ユニット一覧を新しい順に表示。",
      } },
    ],
  },
  {
    date: "2026-11-15",
    title: { en: "Home page", ja: "ホーム" },
    entries: [
      { kind: "feature", text: {
        en: "Home page with current events, new units and the live summon banners with their rate-ups.",
        ja: "開催中のイベント、新ユニット、現在の召喚とピックアップを表示するホームページ。",
      } },
    ],
  },
  {
    date: "2026-11-12",
    title: { en: "Game update", ja: "ゲーム更新" },
    entries: [
      { kind: "unit", units: [2934, 2935, 2933] },
      { kind: "feature", text: {
        en: "Conditions are written out as readable text across the site.",
        ja: "発動条件をサイト全体で読みやすい文章で表示。",
      } },
    ],
  },
  {
    date: "2026-11-09",
    title: { en: "Readable view", ja: "読みやすい表示" },
    entries: [
      { kind: "feature", text: {
        en: "Unit page Readable view: skills and abilities as sentences.",
        ja: "ユニット詳細の文章表示: スキルとアビリティを文章で表示。",
      } },
    ],
  },
  {
    date: "2026-11-05",
    title: { en: "Game update", ja: "ゲーム更新" },
    entries: [
      { kind: "unit", units: [2932, 2931] },
    ],
  },
  {
    date: "2026-10-30",
    entries: [
      { kind: "feature", text: {
        en: "Clean page links (no #) and a sitemap for search engines.",
        ja: "ページURLから # を削除、検索エンジン用サイトマップを追加。",
      } },
    ],
  },
  {
    date: "2026-10-29",
    title: { en: "Game update", ja: "ゲーム更新" },
    entries: [
      { kind: "unit", units: [2925, 2926, 2927] },
      { kind: "feature", text: {
        en: "Enemy special effects are labelled from the game's own data; Empire story chapter banners.",
        ja: "敵の特殊効果をゲームデータに基づいて表示。帝国編のストーリーバナーを追加。",
      } },
    ],
  },
  {
    date: "2026-10-22",
    title: { en: "Game update: Shadow Empire", ja: "ゲーム更新: 影の帝国" },
    entries: [
      { kind: "unit", units: [2914, 2915, 2916, 2912, 2917, 2918, 2913] },
    ],
  },
  {
    date: "2026-10-15",
    title: { en: "Game update: Halloween", ja: "ゲーム更新: ハロウィン" },
    entries: [
      { kind: "unit", units: [2907, 2908, 2906, 2909] },
    ],
  },
];

// the top release's date plus its entry count: entries added to it later
// show the popup again
export const latestKey = () => `changelog:${RELEASES[0].date}#${RELEASES[0].entries.length}`;

const seen = createSeenStore("aigis.seen");
export const restoreSeen = seen.restore;
export const markSeen = seen.markSeen;

// other site data stored before this module loaded (language, UI state):
// read once at import, before the app writes anything of its own
const hadSiteData = (() => {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("aigis") && k !== "aigis.seen") return true;
    }
  } catch { /* storage unavailable */ }
  return false;
})();
// a visitor with no seen record and no other site data has nothing to catch up on
export const isFreshVisitor = () => seen.isFresh() && !hadSiteData;
export const useShouldShow = seen.useShouldShow;

// every key a release has had, newest first: one per entry count, from the current count down
const releaseKeys = RELEASES.map((r) =>
  Array.from({ length: r.entries.length }, (_, i) => `changelog:${r.date}#${r.entries.length - i}`));
const allKeys = releaseKeys.flat();

/** Releases the visitor has not seen, for the menu badge: those above the newest one seen, plus that one when
 *  entries were added to it since (none on a first visit). */
export function useUnseenReleases(): number {
  const before = seen.useUnseenCount(allKeys);
  let start = 0;
  for (let i = 0; i < releaseKeys.length; i++) {
    const n = releaseKeys[i].length;
    if (before < start + n) return i + (before > start ? 1 : 0);
    start += n;
  }
  return RELEASES.length;
}
