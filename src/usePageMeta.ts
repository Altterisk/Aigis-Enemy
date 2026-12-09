import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { applyHead } from "@altterisk/game-hub/meta/dom";
import { languageAlternates, languagePath } from "@altterisk/game-hub";
import { LANG_CONFIG, getLang } from "./i18n";
import { site, type PageMeta } from "./meta";

/** Title, description, canonical, language alternates and Open Graph tags for the current route. null leaves them
 *  as they are. The router's pathname has no /ja prefix; a Japanese page's canonical has it. */
export function usePageMeta(page: PageMeta | null) {
  const { pathname } = useLocation();
  // useHead([]) would clear the tags a detail page set; null must not touch them
  const sig = page && JSON.stringify(page.noindex
    ? site.headTags(page, null)
    : [...site.headTags(page, site.canonicalUrl(languagePath(LANG_CONFIG, getLang(), pathname))), ...languageAlternates(LANG_CONFIG, site.url, pathname)]);
  useEffect(() => {
    if (sig) applyHead(JSON.parse(sig));
  }, [sig]);
}
