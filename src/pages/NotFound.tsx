import { NotFound as HubNotFound } from "@altterisk/game-hub";
import { NOT_FOUND_META } from "../meta";
import { usePageMeta } from "../usePageMeta";
import { routerLink } from "../components";
import { useL } from "../i18n";

// Unknown paths: the host answers every path with index.html, so this page
// marks itself noindex.
export default function NotFound() {
  usePageMeta(NOT_FOUND_META);
  const L = useL();
  return (
    <HubNotFound title={L("Page not found", "ページが見つかりません")}
      hint={L("The link may be old, or the page has moved.", "リンクが古いか、ページが移動した可能性があります。")}
      homeLabel={L("Go to the home page", "ホームへ")} renderLink={routerLink}
      links={[
        { href: "/units", label: L("Units", "ユニット") },
        { href: "/enemies", label: L("Enemies", "敵") },
        { href: "/stages", label: L("Stages", "ステージ") },
      ]} />
  );
}
