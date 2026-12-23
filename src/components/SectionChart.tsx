"use client";
import Link from "next/link";
import { useState } from "react";
import { useSize } from "./chartTools";

/**
 * Graphique au-dessus d'un tableau (façon Stock Analysis) : légende cliquable, barres, 5 ans / 10 ans / Max.
 * Les périodes arrivent du plus ancien au plus récent (TTM en dernier). Un compte gratuit ne reçoit que 5 ans :
 * 10 ans et Max renvoient alors vers Premium.
 */
export type ChartSeries = { name: string; color: string; values: (number | null)[]; on?: boolean };

const fr = (v: number, d: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
function fmt(v: number, unit: "money" | "pct") {
  if (unit === "pct") return `${fr(v * 100, 1)} %`;
  const a = Math.abs(v);
  if (a >= 1e12) return `${fr(v / 1e12, 2)} T`;
  if (a >= 1e9) return `${fr(v / 1e9, a >= 1e11 ? 0 : 1)} Md`;
  if (a >= 1e6) return `${fr(v / 1e6, a >= 1e8 ? 0 : 1)} M`;
  return fr(v, 0);
}
/** Barre au bout arrondi (en haut si positive, en bas si négative). */
function bar(x: number, w: number, y0: number, y1: number) {
  const r = Math.min(w / 2, 9, Math.abs(y1 - y0)), d = y1 <= y0 ? 1 : -1;
  return `M${x},${y0}V${y1 + d * r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + d * r}V${y0}Z`;
}

export function SectionChart({ title, labels, series, unit, nested, step, full, currency }: {
  title: string; labels: string[]; series: ChartSeries[]; unit: "money" | "pct";
  /** Une seule barre par période, chaque part dans la précédente (bénéfice dans le chiffre d'affaires) ; sinon barres côte à côte. */ nested?: boolean;
  /** Périodes par an (1 en annuel, 4 en trimestriel). */ step: number; /** false = compte gratuit (5 ans seulement). */ full: boolean; currency: string;
}) {
  const [range, setRange] = useState<5 | 10 | 0>(5);
  const [on, setOn] = useState(series.map((s) => s.on !== false));
  const [hov, setHov] = useState<number | null>(null);
  const [box, { w: W, h: H }] = useSize<HTMLDivElement>();
  const hasTtm = labels.at(-1) === "TTM" || labels.at(-1) === "Latest";
  const periods = labels.length - (hasTtm ? 1 : 0);
  const keep = range ? Math.min(periods, range * step) : periods;
  const from = periods - keep;
  const L = labels.slice(from);
  const S = series.map((s, i) => ({ ...s, values: s.values.slice(from), on: on[i] })).filter((s) => s.on && s.values.some((v) => v != null));

  const vals = S.flatMap((s) => s.values.filter((v): v is number => v != null));
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  // Dessin en pixels écran, sans grille ni axe : les montants sont écrits sur le graphique ou lus au doigt.
  const pt = 30, pb = 34, n = L.length, bw = W / Math.max(n, 1);
  const X = (i: number) => bw * i + bw / 2;
  const Y = (v: number) => pt + ((hi - v) / (hi - lo || 1)) * (H - pt - pb);
  const every = Math.max(1, Math.ceil((L.some((l) => l.length > 6) ? 78 : 50) / Math.max(bw, 1))); // place pour « T3 2025 » ou « 2025 »
  // Période lue : celle du doigt ou de la souris, sinon la plus récente.
  const cur = hov ?? n - 1;

  // Souris ou doigt qui glisse : la valeur suit (touch-action: pan-y laisse le défilement vertical de la page).
  // Au doigt, la période touchée reste sélectionnée ; un défilement de la page l'annule.
  const track = (e: React.PointerEvent) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0; for (let i = 1; i < n; i++) if (Math.abs(X(i) - x) < Math.abs(X(best) - x)) best = i;
    setHov(n ? best : null);
  };
  return (
    <div className="sc">
      <div className="sc-hd">
        <h3>{title}<span className="sc-per">{L[cur]}</span></h3>
        <div className="sc-ctl">
          {([5, 10, 0] as const).map((r) => full
            ? <button key={r} type="button" aria-pressed={range === r} onClick={() => { setRange(r); setHov(null); }}>{r ? `${r} ans` : "Max"}</button>
            : r === 5 ? <button key={r} type="button" aria-pressed>5 ans</button>
            : <Link key={r} href="/abonnement/choix?offre=premium" title="Réservé aux membres Premium">{r ? `${r} ans` : "Max"} 🔒</Link>)}
        </div>
      </div>
      <div className="sc-plot" ref={box} onPointerDown={track} onPointerMove={track} onPointerLeave={(e) => { if (e.pointerType === "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}>
      {W > 0 && <svg width={W} height={H} role="img" aria-label={`${title}, en ${unit === "pct" ? "pourcentage" : currency}`}>
        <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} className="sc-zero" />
        {L.map((l, i) => (n - 1 - i) % every === 0 && <text key={i} x={Math.max(26, Math.min(W - 26, X(i)))} y={H - 10} className="sc-x" textAnchor="middle">{l}</text>)}
        {L.map((_, i) => {
          const k = nested ? 1 : S.length, w = Math.min((bw * (nested ? 0.68 : 0.76)) / k, nested ? 60 : 48), gap = nested ? 0 : Math.min(4, bw * 0.05), x0 = X(i) - (w * k) / 2;
          const bars = S.map((s, j) => ({ s, v: s.values[i], x: x0 + (nested ? 0 : j * w) + gap / 2 })).filter((b): b is typeof b & { v: number } => b.v != null);
          // Barres emboîtées : la plus grande derrière, pour qu'aucune part ne soit cachée.
          if (nested) bars.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
          const main = S[0]?.values[i], top = Math.min(...bars.map((b) => Y(Math.max(b.v, 0))));
          return (
            <g key={i} className={hov != null && hov !== i ? "sc-dim" : undefined}>
              {bars.map((b) => <path key={b.s.name} d={bar(b.x, Math.max(w - gap, 1), Y(0), Y(b.v))} fill={b.s.color} />)}
              {nested
                ? bw >= 54 && main != null && <text x={X(i)} y={top - 9} className="sc-v" textAnchor="middle">{fmt(main, unit)}</text>
                : w >= 46 && bars.map((b) => <text key={b.s.name} x={b.x + (w - gap) / 2} y={b.v < 0 ? Y(b.v) + 18 : Y(b.v) - 9} className="sc-v" textAnchor="middle">{fmt(b.v, unit)}</text>)}
            </g>
          );
        })}
      </svg>}
      {hov != null && S.length > 0 && (
        <div className="sc-tip" style={{ left: `${(X(hov) / W) * 100}%`, transform: `translateX(${X(hov) > W * 0.6 ? "calc(-100% - 10px)" : X(hov) < W * 0.25 ? "10px" : "-50%"})` }}>
          <b>{L[hov]}</b>
          {S.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}<em>{s.values[hov] == null ? "—" : fmt(s.values[hov]!, unit)}</em></span>)}
        </div>
      )}
      </div>
      <div className="sc-lg">
        {series.map((s, i) => s.values.some((v) => v != null) && (
          <button key={s.name} type="button" className={on[i] ? "" : "off"} aria-pressed={on[i]} onClick={() => setOn((o) => o.map((x, k) => (k === i ? !x : x)))}>
            <i style={{ background: s.color }} />{s.name}<em>{s.values[from + cur] == null ? "—" : fmt(s.values[from + cur]!, unit)}</em>
          </button>
        ))}
      </div>
    </div>
  );
}
