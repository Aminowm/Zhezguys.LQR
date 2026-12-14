import { useMemo, useState } from "react";
import { Search, Plus, Minus, Check, Package } from "lucide-react";
import { useLang, useT, DictKey } from "../../i18n";
import { CATALOG_BY_ID, CATS, Cat, CatalogItem, partMass, searchCatalog } from "../../robot/catalog";
import { driveMotorSpec, massOfPart, newPartFromCatalog, partHeight, partZ, RobotBuild, wheelWidth } from "../../robot/build";
import { bentProfile, footprint } from "../../robot/bentBeams";
import { BentGlyph } from "./BentGlyph";
import NumInput from "../ui/NumInput";

const fmtG = (g: number) => (g >= 10 ? g.toFixed(0) : g >= 1 ? g.toFixed(1) : g.toFixed(2));

export function useItemName() {
  const lang = useLang((s) => s.lang);
  return (c: CatalogItem) => (lang === "en" ? c.en : c.ru);
}

export default function CatalogPanel({ value: b, onChange, onSelect }: { value: RobotBuild; onChange(b: RobotBuild): void; onSelect(id: string): void }) {
  const t = useT();
  const name = useItemName();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Cat | "all">("all");
  const items = useMemo(() => searchCatalog(q, cat), [q, cat]);
  const bulk = b.bulk ?? {};

  const add = (c: CatalogItem) => {
    if (c.wheelD) {
      onChange({ ...b, wheelId: c.id, wheelDiameterMm: c.wheelD });
      return;
    }
    if (c.kind) {
      const z = c.kind === "colorSensor" || c.kind === "distanceSensor" || c.kind === "forceSensor" ? 6 : undefined;
      const p = newPartFromCatalog(c, 48 + (b.parts.length % 4) * 8, ((b.parts.length % 3) - 1) * 24, z);
      // Keep a new liftarm visible above the other parts at its insertion point.
      if (p.kind === "beam") {
        p.x = 0;
        p.y = 0;
        const overWheel = p.wid + wheelWidth(b.wheelDiameterMm) > b.axleTrackMm;
        let top = overWheel ? b.wheelDiameterMm : (b.wheelDiameterMm + driveMotorSpec(b).h) / 2;
        for (const other of b.parts) {
          const { len, wid } = footprint(other);
          if (2 * Math.abs(other.x) < len + p.len && 2 * Math.abs(other.y) < wid + p.wid) {
            top = Math.max(top, partZ(other, b) + partHeight(other));
          }
        }
        p.z = Math.min(300, Math.ceil(top / 8) * 8);
      }
      onChange({ ...b, parts: [...b.parts, p] });
      onSelect(p.id);
      return;
    }
    onChange({ ...b, bulk: { ...bulk, [c.id]: (bulk[c.id] ?? 0) + 1 } });
  };
  const setQty = (id: string, n: number) => {
    const next = { ...bulk };
    if (n <= 0) delete next[id];
    else next[id] = n;
    onChange({ ...b, bulk: next });
  };
  const setOverride = (id: string, g: number | null) => {
    const next = { ...(b.massOverride ?? {}) };
    if (g === null || !(g > 0)) delete next[id];
    else next[id] = g;
    onChange({ ...b, massOverride: next });
  };

  // "In the robot": placed parts grouped by catalog id + counted small parts
  const placedGroups = useMemo(() => {
    const m = new Map<string, { key: string; label: string; num: string; n: number; mass: number; catalogId?: string; partId: string; own?: boolean }>();
    for (const p of b.parts) {
      const own = p.kind === "attachment" || !p.catalogId;
      const c = p.catalogId ? CATALOG_BY_ID[p.catalogId] : undefined;
      const key = own ? p.kind + ":" + p.id : p.catalogId!;
      const label = c ? name(c) : p.kind === "frame" ? name(CATALOG_BY_ID.chassis) : name(CATALOG_BY_ID.block);
      const g = m.get(key) ?? { key, label: p.name || label, num: c?.num ?? "", n: 0, mass: 0, catalogId: p.catalogId, partId: p.id, own: own && p.kind !== "frame" };
      g.n += 1;
      g.mass += massOfPart(p, b);
      m.set(key, g);
    }
    return [...m.values()];
  }, [b, name]);

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="search-pill">
        <Search size={16} aria-hidden />
        <input aria-label={t("builder.search")} placeholder={t("builder.search")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="chips" role="group" aria-label={t("builder.categories")}>
        <button type="button" aria-pressed={cat === "all"} onClick={() => setCat("all")}>{t("builder.cat.all")}</button>
        {CATS.map((c) => (
          <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{t(`builder.cat.${c}` as DictKey)}</button>
        ))}
      </div>
      <div className="catalog-list" role="list">
        {items.length === 0 && <p className="small muted" style={{ padding: 8 }}>{t("builder.noResults")}</p>}
        {items.map((c) => {
          const shape = c.kind && bentProfile({ kind: c.kind, catalogId: c.id });
          const qty = bulk[c.id] ?? 0;
          const inUse = c.wheelD ? b.wheelId === c.id : false;
          return (
            <div key={c.id} className="catalog-row" role="listitem">
              <div style={{ minWidth: 0 }}>
                <div className="catalog-name">{name(c)}</div>
                <div className="tiny muted num">
                  {c.num ? `#${c.num} · ` : ""}≈ {fmtG(partMass(c.id, b.massOverride))} g
                  {!c.kind && !c.wheelD ? ` · ${t("builder.counted")}` : ""}
                </div>
              </div>
              {shape && (
                <svg width="56" height="34" viewBox="-35 -18 70 36" aria-hidden="true">
                  <BentGlyph shape={shape} rotation={3} color="var(--primary)" />
                </svg>
              )}
              {qty > 0 && <span className="pill num">×{qty}</span>}
              <button
                type="button"
                className={"icon-btn sm round" + (inUse ? " active" : "")}
                aria-label={c.wheelD ? t("builder.useWheels") : t("builder.add")}
                title={c.wheelD ? t("builder.useWheels") : t("builder.add")}
                onClick={() => add(c)}
              >
                {inUse ? <Check size={16} /> : <Plus size={16} />}
              </button>
            </div>
          );
        })}
      </div>

      <div className="label row" style={{ gap: 6, marginTop: 4 }}><Package size={15} /> {t("builder.inRobot")}</div>
      <div className="bom">
        {placedGroups.map((g) => (
          <div key={g.key} className="bom-row">
            <button type="button" className="catalog-name bom-select" onClick={() => onSelect(g.partId)}>
              {g.label}{g.num && <span className="tiny muted"> #{g.num}</span>}
            </button>
            <span className="num small">×{g.n}</span>
            {g.own ? (
              <span className="unit-input" style={{ width: 84 }} title={t("builder.mass")}>
                <NumInput
                  className="input num"
                  style={{ minHeight: 30, padding: "4px 26px 4px 8px", fontSize: 12.5 }}
                  aria-label={`${g.label} — ${t("builder.mass")}`}
                  min={0.01}
                  max={3000}
                  value={g.mass}
                  onCommit={(v) => v && v > 0 && onChange({ ...b, parts: b.parts.map((p) => (p.id === g.partId ? { ...p, mass: v } : p)) })}
                />
                <span style={{ right: 8, fontSize: 11 }}>g</span>
              </span>
            ) : (
              <span className="num small muted" style={{ width: 84, textAlign: "right" }}>{fmtG(g.mass)} g</span>
            )}
          </div>
        ))}
        {Object.entries(bulk).map(([id, n]) => {
          const c = CATALOG_BY_ID[id];
          if (!c) return null;
          return (
            <div key={id} className="bom-row">
              <span className="catalog-name" style={{ flex: 1 }}>{name(c)}<span className="tiny muted"> #{c.num}</span></span>
              <span className="qty">
                <button type="button" aria-label="−" onClick={() => setQty(id, n - 1)}><Minus size={13} /></button>
                <input aria-label={name(c)} className="num" value={n} onChange={(e) => setQty(id, Math.max(0, Math.min(999, Number(e.target.value) || 0)))} />
                <button type="button" aria-label="+" onClick={() => setQty(id, n + 1)}><Plus size={13} /></button>
              </span>
              <span className="unit-input" style={{ width: 84 }} title={t("builder.weighed")}>
                <NumInput
                  className="input num"
                  style={{ minHeight: 30, padding: "4px 26px 4px 8px", fontSize: 12.5 }}
                  aria-label={t("builder.weighed")}
                  min={0.01}
                  max={3000}
                  allowEmpty
                  value={b.massOverride?.[id] ?? c.mass}
                  onCommit={(v) => setOverride(id, v ?? null)}
                />
                <span style={{ right: 8, fontSize: 11 }}>g</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
