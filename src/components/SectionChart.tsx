"use client";
import Link from "next/link";
import { useState } from "react";
import { niceStep, useSize } from "./chartTools";

/**
 * Graphique au-dessus d'un tableau (façon Stock Analysis) : légende cliquable, courbe ou barres, 5 ans / 10 ans / Max.
 * Les périodes arrivent du plus ancien au plus récent (TTM en dernier). Un compte gratuit ne reçoit que 5 ans :
 * 10 ans et Max renvoient alors vers Premium.
 */
export type ChartSeries = { name: string; color: string; values: (number | null)[]; on?: boolean };
type Kind = "area" | "line" | "bars";

const fr = (v: number, d: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
function fmt(v: number, unit: "money" | "pct") {
  if (unit === "pct") return `${fr(v * 100, 1)} %`;
  const a = Math.abs(v);
  if (a >= 1e12) return `${fr(v / 1e12, 2)} T`;
  if (a >= 1e9) return `${fr(v / 1e9, a >= 1e11 ? 0 : 1)} Md`;
  if (a >= 1e6) return `${fr(v / 1e6, a >= 1e8 ? 0 : 1)} M`;
  return fr(v, 0);
}
/** Graduations « rondes » couvrant [lo, hi]. */
function ticks(lo: number, hi: number) {
  const step = niceStep(hi - lo || Math.abs(hi) || 1);
  const a = Math.floor(lo / step) * step, out: number[] = [];
  for (let v = a; v <= hi + step * 0.001; v += step) out.push(+v.toFixed(10));
  if (out.at(-1)! < hi) out.push(out.at(-1)! + step);
  return out;
}

/** Barre au bout arrondi (en haut si positive, en bas si négative). */
function bar(x: number, w: number, y0: number, y1: number) {
  const r = Math.min(w / 2, 9, Math.abs(y1 - y0)), d = y1 <= y0 ? 1 : -1;
  return `M${x},${y0}V${y1 + d * r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + d * r}V${y0}Z`;
}

export function SectionChart({ title, labels, series, unit, kind = "line", step, full, currency }: {
  title: string; labels: string[]; series: ChartSeries[]; unit: "money" | "pct"; kind?: Kind;
  /** Périodes par an (1 en annuel, 4 en trimestriel). */ step: number; /** false = compte gratuit (5 ans seulement). */ full: boolean; currency: string;
}) {
  const [range, setRange] = useState<5 | 10 | 0>(5);
  const [type, setType] = useState<Kind>(kind);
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
  const tk = vals.length ? ticks(Math.min(0, ...vals), Math.max(0, ...vals)) : [0, 1];
  const lo = tk[0], hi = tk.at(-1)!;
  // Dessin en pixels écran, sans grille ni axe : les montants sont écrits sur le graphique ou lus au doigt.
  const isBar = type === "bars", pt = 30, pb = 34, pl = isBar ? 0 : 30, pr = pl;
  const n = L.length, bw = (W - pl - pr) / Math.max(n, 1);
  const X = (i: number) => (isBar || n === 1 ? pl + bw * i + bw / 2 : pl + (i * (W - pl - pr)) / (n - 1));
  const Y = (v: number) => pt + ((hi - v) / (hi - lo || 1)) * (H - pt - pb);
  const every = Math.max(1, Math.ceil(60 / Math.max(bw, 1))); // un libellé tous les 60 px au plus serré
  const showVals = bw >= 54, wide = W >= 640;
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
          <span className="sc-sep" />
          <button type="button" aria-pressed={!isBar} onClick={() => setType(kind === "bars" ? "line" : kind)}>Courbe</button>
          <button type="button" aria-pressed={isBar} onClick={() => setType("bars")}>Barres</button>
        </div>
      </div>
      <div className="sc-plot" ref={box} onPointerDown={track} onPointerMove={track} onPointerLeave={(e) => { if (e.pointerType === "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}>
      {W > 0 && <svg width={W} height={H} role="img" aria-label={`${title}, en ${unit === "pct" ? "pourcentage" : currency}`}>
        <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} className="sc-zero" />
        {L.map((l, i) => (n - 1 - i) % every === 0 && <text key={i} x={Math.max(26, Math.min(W - 26, X(i)))} y={H - 10} className="sc-x" textAnchor="middle">{l}</text>)}
        {isBar
          ? L.map((l, i) => {
              const gap = Math.min(4, bw * 0.05), mid = S.length > 2;
              const w = Math.min((bw * 0.74) / S.length, 60), x0 = X(i) - (w * S.length) / 2;
              const v0 = S[0]?.values[i], top = Math.min(...S.map((s) => Y(Math.max(s.values[i] ?? 0, 0))));
              return (
                <g key={i} className={hov != null && hov !== i ? "sc-dim" : undefined}>
                  {S.map((s, j) => s.values[i] != null && <path key={s.name} d={bar(x0 + j * w + gap / 2, Math.max(w - gap, 1), Y(0), Y(s.values[i]!))} fill={s.color} />)}
                  {showVals && v0 != null && <text x={mid ? X(i) : x0 + w / 2} y={(mid ? top : Y(Math.max(v0, 0))) - 9} className="sc-v" textAnchor="middle">{fmt(v0, unit)}</text>}
                </g>
              );
            })
          : S.map((s, j) => {
              const pts = s.values.map((v, i) => (v == null ? null : [X(i), Y(v)] as const));
              const seg = pts.filter((p): p is readonly [number, number] => !!p);
              if (!seg.length) return null;
              const d = seg.map((p) => p.join(",")).join(" ");
              const last = seg.at(-1)!;
              return (
                <g key={s.name}>
                  <polyline points={d} fill="none" stroke={s.color} strokeWidth={3.25} strokeLinejoin="round" strokeLinecap="round" />
                  {hov == null && <circle cx={last[0]} cy={last[1]} r={5} fill={s.color} />}
                  {showVals && j < (wide ? 2 : 1) && s.values.map((v, i) => v != null && <text key={i} x={X(i)} y={Y(v) - 13} className="sc-v" textAnchor="middle">{fmt(v, unit)}</text>)}
                  {s.values.map((v, i) => v != null && <circle key={`h${i}`} cx={X(i)} cy={Y(v)} r={8} fill="transparent"><title>{`${s.name} ${L[i]} : ${fmt(v, unit)}`}</title></circle>)}
                </g>
              );
            })}
        {hov != null && !isBar && <line x1={X(hov)} x2={X(hov)} y1={pt} y2={H - pb} stroke="#C3C8D4" strokeWidth={1.5} />}
        {hov != null && !isBar && S.map((s) => s.values[hov] != null && <circle key={s.name} cx={X(hov)} cy={Y(s.values[hov]!)} r={8} fill={s.color} stroke="#fff" strokeWidth={3} />)}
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
