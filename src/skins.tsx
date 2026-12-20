// One skin: its art (opens the lightbox), icon, name, artist and how it is
// unlocked. Used by the unit page's Skins tab and by /skins.
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { skinArtUrl, skinIconUrl } from "./data";
import { useL } from "./i18n";
import type { Skin } from "./types";

/** "2026/9/18 11:00:00" -> "2026-09-18". */
function day(s: string): string {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(s);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : s;
}

/** Parses the game's "YYYY/M/D hh:mm:ss" (Japan time). */
function when(s: string): number {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], (+(m[4] ?? 0)) - 9, +(m[5] ?? 0), +(m[6] ?? 0));
}

export function skinName(s: Skin, L: ReturnType<typeof useL>): string {
  return s.name || L("Skin #{n}", "スキン #{n}", { n: s.id });
}

export function SkinIcon({ skin, className }: { skin: Skin; className?: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return <div className={`aigis-skin-icon aigis-skin-icon--missing ${className || ""}`} />;
  return <img className={`aigis-skin-icon ${className || ""}`} src={skinIconUrl(skin.id)} alt="" loading="lazy" onError={() => setOk(false)} />;
}

export function SkinCard({ skin, onOpenArt, children }: {
  skin: Skin;
  onOpenArt?: () => void;
  children?: ReactNode;
}) {
  const L = useL();
  const [artOk, setArtOk] = useState(true);
  const name = skinName(skin, L);
  const now = Date.now();
  return (
    <article className="aigis-skin-card" id={`skin-${skin.id}`}>
      <button className="aigis-skin-art" onClick={onOpenArt} title={L("View full art", "イラストを拡大")} disabled={!onOpenArt || !artOk}>
        {artOk
          ? <img src={skinArtUrl(skin.id)} alt={name} loading="lazy" onError={() => setArtOk(false)} />
          : <SkinIcon skin={skin} />}
      </button>
      <div className="aigis-skin-body">
        <div className="aigis-skin-head">
          <SkinIcon skin={skin} />
          <div className="aigis-skin-names">
            <div className="aigis-skin-name">{name}</div>
            <div className="muted small hub-id">#{skin.id}</div>
          </div>
        </div>
        <dl className="aigis-skin-facts">
          {skin.artist && (
            <>
              <dt>{L("Artist", "イラスト")}</dt>
              <dd><Link to={`/artists?artist=${encodeURIComponent(skin.artist)}`}>{skin.artist}</Link></dd>
            </>
          )}
          <dt>{L("Unlock", "入手")}</dt>
          <dd>
            {skin.shop && skin.shop.length > 0 ? (
              <ul className="aigis-skin-shop">
                {skin.shop.map((r, i) => {
                  const open = when(r.open), close = when(r.close);
                  const state = now < open ? "upcoming" : now <= close ? "on-sale" : "ended";
                  return (
                    <li key={i}>
                      {L("Skin shop", "スキンショップ")} · {r.price} 神聖結晶 · {day(r.open)} – {day(r.close)}
                      {state === "on-sale" && <span className="hub-badge aigis-skin-badge">{L("on sale", "販売中")}</span>}
                      {state === "upcoming" && <span className="hub-badge">{L("upcoming", "販売予定")}</span>}
                    </li>
                  );
                })}
              </ul>
            ) : skin.free ? (
              <span>{L("Not sold in the skin shop", "スキンショップ販売なし")}</span>
            ) : (
              <span>{L("Not listed in the skin shop", "スキンショップ未掲載")}</span>
            )}
          </dd>
        </dl>
        {children}
      </div>
    </article>
  );
}
