// One unit of the list index as a hub UnitTile. Row density: icon, name,
// #id, "Japanese name · rarity · base class", trait tags as badges.
// Compact (icon density): icon and name.
import { Link } from "react-router-dom";
import { UnitTile, routerLinks, type UnitFlag } from "@altterisk/game-hub";
import { releasedWithin } from "@altterisk/game-hub/time";
import { UnitImage } from "./components";
import { tagName, useLocalisation } from "./data";
import { altName, gameName, rarityName, useL } from "./i18n";
import type { UnitIndexEntry } from "./types";

const routerLink = routerLinks(Link, "to");

/** "New" for a unit released in the last 14 days; nothing while `now` is unknown. */
function newFlag(u: UnitIndexEntry, now: number | null | undefined, L: ReturnType<typeof useL>): UnitFlag | undefined {
  const d = u.implementation_date;
  return now != null && d && releasedWithin(d, now)
    ? { kind: "new", label: L("New", "新着"), title: L("Released {date}", "{date} 実装", { date: d }) } : undefined;
}

export function UnitIndexTile({ u, compact, now }: { u: UnitIndexEntry; compact?: boolean; now?: number | null }) {
  const loc = useLocalisation();
  const L = useL();
  const flag = newFlag(u, now, L);
  // compact: icon + name only; rarity, class and tags show in the link's hover card
  if (compact) {
    return (
      <UnitTile
        density="icon"
        href={`/units/${u.id}`}
        renderLink={routerLink}
        art={<UnitImage kind="icon" id={u.id} alt={String(u.id)} />}
        title={gameName(u.name_en, u.name) || L("(unnamed)", "(名前なし)")}
        flag={flag}
      />
    );
  }
  return (
    <UnitTile
      density="row"
      href={`/units/${u.id}`}
      renderLink={routerLink}
      art={<UnitImage kind="icon" id={u.id} alt={String(u.id)} />}
      title={gameName(u.name_en, u.name) || L("(unnamed)", "(名前なし)")}
      id={`#${u.id}`}
      flag={flag}
      subtitle={[altName(u.name_en, u.name) ? u.name : "", rarityName(u.rarity), (u.class && loc?.classes[u.class]) || u.class || "?"]
        .filter(Boolean).join(" · ")}
      badges={u.tags?.length ? u.tags.map((t) => <span className="hub-badge" key={t}>{tagName(loc, t)}</span>) : undefined}
    />
  );
}
