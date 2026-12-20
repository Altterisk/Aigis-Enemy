// /skins -- every unit skin (data/skins.json), newest
// first, with the units that can wear it. ?q= filters by skin name, artist
// or unit name.
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Lightbox, PageHeader, SearchBox } from "@altterisk/game-hub";
import { skinArtUrl, useSkins, useUnits } from "../data";
import { UnitImage } from "../components";
import { SkinCard, skinName } from "../skins";
import { gameName, useL } from "../i18n";

const fold = (s: string) =>
  s.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export default function Skins() {
  const L = useL();
  const skins = useSkins();
  const { units } = useUnits();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const setQ = (v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set("q", v); else next.delete("q");
    setParams(next, { replace: true });
  };
  const [openAt, setOpenAt] = useState<number | null>(null);

  const byId = useMemo(() => new Map((units || []).map((u) => [u.id, u])), [units]);
  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return [...(skins || [])].reverse().filter((s) => !needle
      || [s.name, s.artist, String(s.id), ...s.cards.flatMap((c) => [byId.get(c)?.name, byId.get(c)?.name_en])]
        .some((t) => t && fold(t).includes(needle)));
  }, [skins, q, byId]);

  if (!skins) return <p className="loading">{L("Loading skins…", "スキンを読み込み中…")}</p>;

  return (
    <div>
      <PageHeader title={L("Skins", "スキン")} />
      <p className="muted">
        {L("Alternate outfits for units: art, artist, how each is unlocked and the units that can wear it. {n} skins.",
          "ユニットの着せ替え衣装。イラスト・イラストレーター・入手方法・対象ユニット。全 {n} 種。", { n: skins.length })}
      </p>
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder={L("Search skin / artist / unit name", "スキン・イラストレーター・ユニット名で検索")} />
        <span className="count">{L("{n} skins", "{n} 種", { n: shown.length })}</span>
      </div>
      {shown.length === 0 && <p className="muted">{L("No skin matches.", "該当するスキンがありません。")}</p>}
      <div className="aigis-skin-grid">
        {shown.map((s, i) => (
          <SkinCard key={s.id} skin={s} onOpenArt={() => setOpenAt(i)}>
            <div className="aigis-skin-units">
              <span className="muted small">{L("Units", "対象ユニット")}</span>
              <div className="aigis-skin-unit-icons">
                {s.cards.map((c) => {
                  const u = byId.get(c);
                  return (
                    <Link key={c} to={`/units/${c}?tab=skins`} title={`#${c} ${u ? gameName(u.name_en, u.name) : ""}`}>
                      <UnitImage kind="icon" id={c} className="unit-icon-mini" alt={String(c)} />
                    </Link>
                  );
                })}
              </div>
            </div>
          </SkinCard>
        ))}
      </div>
      <Lightbox
        items={shown.map((s) => ({ srcs: [skinArtUrl(s.id)], label: skinName(s, L) }))}
        index={openAt}
        onIndex={setOpenAt}
        onClose={() => setOpenAt(null)}
      />
    </div>
  );
}
