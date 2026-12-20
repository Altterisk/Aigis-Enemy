// `vite build` only: writes a static HTML file for the unit list in English (dist/units.html, served at /units) and
// for the Japanese home and unit list (dist/ja/index.html, dist/ja/units.html), each with its own title, description,
// canonical, hreflang, Open Graph tags and a plain-HTML summary inside #root, which React replaces on load. Crawlers
// and link previews that don't run JavaScript see the page, not an empty shell. Also writes sitemap.xml (every page in
// both languages); robots.txt is static in public/.
//
// Every other page gets no file: Cloudflare Pages caps a deployment at 20,000 files and public/ alone holds ~18,300.
// They are served by the SPA fallback (index.html, also the English home), set their meta at runtime and are listed in
// the sitemap. Stage and enemy pages are left out of the sitemap.
import fs from "node:fs";
import path from "node:path";
import { escapeHtml as esc } from "@altterisk/game-hub/meta";
import { prerenderPlugin } from "@altterisk/game-hub/build";
import { languageAlternates, languagePath } from "@altterisk/game-hub";
import { DEFAULT_META, LIST_META, LIST_TITLE_JA, SITE_NAME, canonicalUrl, site, sitePath } from "./src/meta.ts";
import { LANG_CONFIG } from "./src/i18n.ts";

/** Cloudflare Pages' limit is 20,000; warn while there is still room. */
const FILE_BUDGET = 19_000;
/** public/ folders that are gitignored and untracked, so never deployed. */
const LOCAL_ONLY = ["sprite-anim", "talk-face", "maps", "story-chara", "story-bg"];

const at = (lang, p) => languagePath(LANG_CONFIG, lang, p);
const a = (href, label) => `<a href="${esc(sitePath(href))}">${esc(label)}</a>`;
const ul = (items) => (items.length ? `<ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>` : "");

/** A page at `p` (no language prefix) in `lang`. */
function page(p, lang, meta, body = "") {
  const crumbs = p === "/" ? [] : [{ name: meta.title, path: at(lang, p) }];
  return {
    path: at(lang, p),
    lang: lang === "en" ? undefined : lang,
    tags: [
      ...site.headTags({ ...meta, jsonLd: crumbs.length ? site.breadcrumbLd(crumbs) : site.websiteLd() }, canonicalUrl(at(lang, p))),
      ...languageAlternates(LANG_CONFIG, site.url, p),
    ],
    body: `<div class="prerender"><h1>${esc(meta.title || SITE_NAME)}</h1><p>${esc(meta.description)}</p>${body}</div>`,
  };
}

const OTHER_LISTS = ["/prince", "/skins", "/stages", "/story", "/enemies", "/collection", "/buffs", "/costgen", "/dps", "/team", "/weather", "/artists", "/changelog"];

function pages({ publicDir }) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(publicDir, "data", `${name}.json`), "utf8"));
  const units = read("units");
  const labelEn = (u) => [u.name_en || u.name || `Unit #${u.id}`, u.name_en && u.name].filter(Boolean).join(" · ");
  const labelJa = (u) => u.name || u.name_en || `ユニット #${u.id}`;
  const unitList = (lang, label) => ul(units.map((u) => a(at(lang, `/units/${u.id}`), label(u))));
  const ja = (p) => ({ ...LIST_META[p], title: LIST_TITLE_JA[p] || LIST_META[p].title });

  const list = [
    page("/units", "en", LIST_META["/units"], unitList("en", labelEn)),
    page("/units", "ja", ja("/units"), unitList("ja", labelJa)),
    page("/", "ja", DEFAULT_META, ul(["/units", ...OTHER_LISTS].map((p) => a(at("ja", p), LIST_TITLE_JA[p] || LIST_META[p].title)))),
  ];

  // served by the SPA fallback: in the sitemap only, in both languages
  const tags = [...new Set(units.flatMap((u) => u.tags ?? []))];
  const extra = ["/", ...OTHER_LISTS, ...units.map((u) => `/units/${u.id}`), ...tags.map((t) => `/tags/${t}`)];
  const extraUrls = [
    canonicalUrl("/"),
    ...LANG_CONFIG.languages.flatMap((l) => extra.filter((p) => p !== "/").map((p) => canonicalUrl(at(l, p)))),
  ];
  return { pages: list, extraUrls };
}

export const prerender = () => prerenderPlugin({
  pages,
  url: canonicalUrl,
  origin: site.url,
  robots: false,
  fileBudget: FILE_BUDGET,
  localOnly: LOCAL_ONLY,
});
