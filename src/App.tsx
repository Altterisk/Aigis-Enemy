import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  EntityPreview, LanguageSuggest, SegmentedButtons, SettingRow, SiteShell, homeLink, routerLinks, withLinkBase, type NavIconName,
} from "@altterisk/game-hub";
import { loadPreview, previewKey, renderPreview, searchEntries, unitQuerySuggest } from "./hubExtras";
import { LIST_META, LIST_TITLE_JA } from "./meta";
import { usePageMeta } from "./usePageMeta";
import { LANGS, LANG_BASE, LANG_CONFIG, hubLabels, saveLang, setLang, useL, useLang, type Lang } from "./i18n";

/** The one-time language line, each in the language it offers. */
const SUGGEST = {
  ja: { message: "このサイトは日本語でも表示できます。", switchTo: "日本語で表示", keep: "English のまま" },
  en: { message: "This site is also available in English.", switchTo: "Show English", keep: "日本語のまま" },
};
import { ChangelogDialog } from "./pages/Changelog";
import { useUnseenReleases } from "./changelog";
import { feedbackLabels } from "./feedbackLabels";
import { storyBgUrl } from "./data";
import { HERO_SCENE } from "./homeArt";

/** The build's date: shown at the foot of Settings and sent with feedback. */
declare const __BUILD_DATE__: string | undefined;
const VERSION = typeof __BUILD_DATE__ === "string" ? __BUILD_DATE__ : undefined;

/** Set in the deploy's settings only; without it there is no feedback button. */
const FEEDBACK_URL: string | undefined = import.meta.env.VITE_FEEDBACK_URL;

/** The home hero's scene, blurred under the top of every page. */
const AMBIENCE = { image: storyBgUrl(HERO_SCENE), opacity: 0.25, position: "center 30%" };

function LanguagePicker() {
  const L = useL();
  const lang = useLang();
  return (
    <SettingRow label={L("Language", "言語")} hint={L(
      "The whole site: menus, names and effect texts. Japanese pages live under /ja/.",
      "サイト全体（メニュー・名前・効果文）の言語。日本語ページは /ja/ 以下のアドレスです。")}>
      <SegmentedButtons className="lang-picker" label={L("Language", "言語")} options={LANGS} selected={lang}
        onToggle={(v) => { if (v !== lang) setLang(v as Lang); }} />
    </SettingRow>
  );
}

export default function App() {
  // list pages here; detail pages and NotFound call usePageMeta themselves
  const { pathname } = useLocation();
  const listPath = pathname.replace(/\/$/, "");
  const listMeta = LIST_META[listPath];
  const lang = useLang();
  usePageMeta(listMeta ? (lang === "ja" && LIST_TITLE_JA[listPath] ? { ...listMeta, title: LIST_TITLE_JA[listPath] } : listMeta) : null);
  const L = useL();
  const hub = hubLabels(lang);
  const navigate = useNavigate();
  const unseen = useUnseenReleases();
  // [href, label, icon, group]: group 0 = game data, 1 = tools
  const nav: [string, string, NavIconName, number][] = [
    ["/units", L("Units", "ユニット"), "units", 0],
    ["/prince", L("Prince", "王子"), "prince", 0],
    ["/skins", L("Skins", "スキン"), "cards", 0],
    ["/collection", L("Collection", "所持"), "collection", 1],
    ["/enemies", L("Enemies", "敵"), "enemies", 0],
    ["/stages", L("Stages", "ステージ"), "stages", 0],
    ["/story", L("Story", "ストーリー"), "story", 0],
    ["/buffs", L("Buffs", "バフ"), "buffs", 1],
    ["/costgen", L("Cost Gen", "コスト回復"), "cost", 1],
    ["/dps", "DPS", "dps", 1],
    ["/team", L("Team", "編成"), "team", 1],
    ["/weather", L("Weather", "天候"), "weather", 0],
  ];
  const item = ([href, label, icon]: (typeof nav)[number]) =>
    ({ href, label, icon, active: pathname === href || pathname.startsWith(`${href}/`) });
  const menu = [
    { items: [{ href: "/", label: L("Home", "ホーム"), icon: "home" as const, active: pathname === "/" }] },
    { title: L("Database", "データベース"), items: nav.filter((n) => n[3] === 0).map(item) },
    { title: L("Tools", "ツール"), items: nav.filter((n) => n[3] === 1).map(item) },
    { title: L("Site", "サイト"), items: [{
      ...item(["/changelog", L("What's new", "更新情報"), "changelog", 2]),
      ...(unseen > 0 ? {
        badge: unseen,
        badgeLabel: L(unseen === 1 ? "1 unseen update" : "{n} unseen updates", "未読の更新 {n}件", { n: unseen }),
      } : {}),
    }] },
  ];
  // contained={false}: pages render straight into <main>, which styles.css sizes
  return (
    <SiteShell
      game="aigis"
      logo={<img src="/logo.png" alt="" />}
      renderHomeLink={homeLink(Link, "to")}
      nav={<>{nav.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}</>}
      menu={menu}
      sidebar={{ labels: { nav: L("Sections", "セクション"), collapse: L("Collapse sidebar", "サイドバーを閉じる"), expand: L("Expand sidebar", "サイドバーを開く") } }}
      search={{
        load: () => searchEntries(nav.map(([href, label]) => [href, label])),
        navigate,
        suggest: unitQuerySuggest,
        labels: { button: L("Search", "検索"), placeholder: L("Search units and events, or buff:atk year:2026…", "ユニット・イベント、または buff:atk year:2026 で検索…") },
      }}
      renderLink={routerLinks(Link, "to")}
      displayFont
      ambience={AMBIENCE}
      settings={{
        label: hub.settingsButton,
        panel: {
          ids: true,
          version: VERSION,
          labels: hub.settings,
          sections: [{ title: L("Language", "言語"), children: <LanguagePicker /> }],
        },
        feedback: FEEDBACK_URL ? { endpoint: FEEDBACK_URL, site: "aigis", labels: feedbackLabels(lang) } : undefined,
      }}
      belowBar={<LanguageSuggest config={LANG_CONFIG} current={lang} labels={SUGGEST} onSwitch={setLang} onKeep={saveLang} />}
      barLabels={hub.bar}
      errorLabels={hub.error}
      skipLabel={hub.skip}
      footer={{
        links: [
          { label: L("What's new", "更新情報"), href: withLinkBase(LANG_BASE, "/changelog") },
          { label: L("Source on GitHub", "ソース (GitHub)"), href: "https://github.com/Altterisk/Aigis-Enemy" },
          { label: L("Portfolio", "ポートフォリオ"), href: "https://altterisk.github.io/portfolio/" },
          { label: "Ko-fi", href: "https://ko-fi.com/altterisk" },
        ],
        labels: hub.footer,
      }}
      resetKey={pathname}
      contained={false}
    >
      <Outlet />
      <ChangelogDialog />
      <EntityPreview match={previewKey} load={loadPreview} render={renderPreview} />
    </SiteShell>
  );
}
