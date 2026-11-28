import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { SegmentedButtons, SiteShell, homeLink, routerLinks } from "@altterisk/game-hub";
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
  const nav: [string, string][] = [
    ["/units", L("Units", "ユニット")],
    ["/prince", L("Prince", "王子")],
    ["/collection", L("Collection", "所持")],
    ["/enemies", L("Enemies", "敵")],
    ["/stages", L("Stages", "ステージ")],
    ["/story", L("Story", "ストーリー")],
    ["/buffs", L("Buffs", "バフ")],
    ["/costgen", L("Cost Gen", "コスト回復")],
    ["/dps", "DPS"],
    ["/team", L("Team", "編成")],
    ["/weather", L("Weather", "天候")],
  ];
  // contained={false}: pages render straight into <main>, which styles.css sizes
  return (
    <SiteShell
      game="aigis"
      logo={<img src="/logo.png" alt="" />}
      renderHomeLink={homeLink(Link, "to")}
      nav={<>{nav.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}</>}
      menu={[{ items: nav.map(([href, label]) => ({ href, label, active: pathname === href || pathname.startsWith(`${href}/`) })) }]}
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
    </SiteShell>
  );
}
