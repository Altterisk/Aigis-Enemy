import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { EntityPreview, SegmentedButtons, SiteShell, homeLink, routerLinks, type NavIconName } from "@altterisk/game-hub";
import { loadPreview, previewKey, renderPreview, searchEntries, unitQuerySuggest } from "./hubExtras";
import { LIST_META } from "./meta";
import { usePageMeta } from "./usePageMeta";
import { LANGS, hubLabels, setLang, useL, useLang, type Lang } from "./i18n";
import { ChangelogDialog } from "./pages/Changelog";

function LanguagePicker() {
  const L = useL();
  const lang = useLang();
  return (
    <SegmentedButtons className="lang-picker" label={L("Language", "言語")} options={LANGS} selected={lang}
      onToggle={(v) => setLang(v as Lang)} />
  );
}

export default function App() {
  // list pages here; detail pages and NotFound call usePageMeta themselves
  const { pathname } = useLocation();
  usePageMeta(LIST_META[pathname.replace(/\/$/, "")] ?? null);
  const L = useL();
  const hub = hubLabels(useLang());
  const navigate = useNavigate();
  // [href, label, icon, group]: group 0 = game data, 1 = tools
  const nav: [string, string, NavIconName, number][] = [
    ["/units", L("Units", "ユニット"), "units", 0],
    ["/prince", L("Prince", "王子"), "prince", 0],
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
    { title: L("Site", "サイト"), items: [item(["/changelog", L("What's new", "更新情報"), "changelog", 2])] },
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
      actions={<LanguagePicker />}
      barLabels={hub.bar}
      errorLabels={hub.error}
      skipLabel={hub.skip}
      footer={{
        links: [
          { label: L("What's new", "更新情報"), href: "/changelog" },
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
