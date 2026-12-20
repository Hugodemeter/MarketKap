"use client";
import Link from "next/link";
import { useRef, useState } from "react";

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
/** Graduations « rondes » (1, 2, 5 × 10^n). */
function ticks(lo: number, hi: number) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / 4, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  const a = Math.floor(lo / step) * step, out: number[] = [];
  for (let v = a; v <= hi + step * 0.001; v += step) out.push(+v.toFixed(10));
  if (out.at(-1)! < hi) out.push(out.at(-1)! + step);
  return out;
}

export function SectionChart({ title, labels, series, unit, kind = "line", step, full, currency }: {
  title: string; labels: string[]; series: ChartSeries[]; unit: "money" | "pct"; kind?: Kind;
  /** Périodes par an (1 en annuel, 4 en trimestriel). */ step: number; /** false = compte gratuit (5 ans seulement). */ full: boolean; currency: string;
}) {
  const [range, setRange] = useState<5 | 10 | 0>(5);
  const [type, setType] = useState<Kind>(kind);
  const [on, setOn] = useState(series.map((s) => s.on !== false));
  const [hov, setHov] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const hasTtm = labels.at(-1) === "TTM" || labels.at(-1) === "Latest";
  const periods = labels.length - (hasTtm ? 1 : 0);
  const keep = range ? Math.min(periods, range * step) : periods;
  const from = periods - keep;
  const L = labels.slice(from);
  const S = series.map((s, i) => ({ ...s, values: s.values.slice(from), on: on[i] })).filter((s) => s.on && s.values.some((v) => v != null));

  const W = 1000, H = 290, pl = 36, pr = 74, pt = 26, pb = 34;
  const vals = S.flatMap((s) => s.values.filter((v): v is number => v != null));
  const tk = vals.length ? ticks(Math.min(0, ...vals), Math.max(0, ...vals)) : [0, 1];
  const lo = tk[0], hi = tk.at(-1)!;
  const n = L.length, bw = (W - pl - pr) / Math.max(n, 1);
  const isBar = type === "bars";
  const X = (i: number) => (isBar || n === 1 ? pl + bw * i + bw / 2 : pl + (i * (W - pl - pr)) / (n - 1));
  const Y = (v: number) => pt + ((hi - v) / (hi - lo || 1)) * (H - pt - pb);
  const every = Math.ceil(n / 12); // pas plus de 12 libellés en bas
  const showVals = n <= 12;

  // Souris ou doigt qui glisse : la valeur suit (touch-action: pan-y laisse le défilement vertical de la page).
  const track = (cx: number) => {
        const r = box.current!.getBoundingClientRect(), x = ((cx - r.left) / r.width) * W;
        let best = 0; for (let i = 1; i < n; i++) if (Math.abs(X(i) - x) < Math.abs(X(best) - x)) best = i;
        setHov(n ? best : null);
      };
  return (
    <div className="sc">
      <div className="sc-hd">
        <h3>{title}</h3>
        <div className="sc-ctl">
          {([5, 10, 0] as const).map((r) => full
            ? <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r ? `${r} ans` : "Max"}</button>
            : r === 5 ? <button key={r} type="button" aria-pressed>5 ans</button>
            : <Link key={r} href="/abonnement/choix?offre=premium" title="Réservé aux membres Premium">{r ? `${r} ans` : "Max"} 🔒</Link>)}
          <span className="sc-sep" />
          <button type="button" aria-pressed={!isBar} onClick={() => setType(kind === "bars" ? "line" : kind)}>Courbe</button>
          <button type="button" aria-pressed={isBar} onClick={() => setType("bars")}>Barres</button>
        </div>
      </div>
      <div className="sc-plot" ref={box} onMouseLeave={() => setHov(null)} onPointerUp={(e) => { if (e.pointerType !== "mouse") setHov(null); }} onPointerCancel={() => setHov(null)} onPointerDown={(e) => track(e.clientX)} onPointerMove={(e) => track(e.clientX)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, en ${unit === "pct" ? "pourcentage" : currency}`}>
        {tk.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={Y(v)} y2={Y(v)} stroke={v === 0 && lo < 0 ? "#d4d4d4" : "#f0f0f0"} /><text x={W - pr + 8} y={Y(v) + 4} className="sc-ax">{fmt(v, unit)}</text></g>)}
        {L.map((l, i) => (i % every === 0 || i === n - 1) && <text key={i} x={X(i)} y={H - 10} className="sc-x" textAnchor="middle">{l}</text>)}
        {isBar
          ? L.map((_, i) => S.map((s, j) => {
              const v = s.values[i]; if (v == null) return null;
              const w = (bw * 0.72) / S.length, x = X(i) - bw * 0.36 + j * w;
              return <rect key={`${i}-${j}`} x={x + 1} width={Math.max(w - 2, 1)} y={Y(Math.max(v, 0))} height={Math.abs(Y(v) - Y(0))} rx={2} fill={s.color}><title>{`${s.name} ${L[i]} : ${fmt(v, unit)}`}</title></rect>;
            }))
          : S.map((s, j) => {
              const pts = s.values.map((v, i) => (v == null ? null : [X(i), Y(v)] as const));
              const seg = pts.filter((p): p is readonly [number, number] => !!p);
              if (!seg.length) return null;
              const d = seg.map((p) => p.join(",")).join(" ");
              const last = seg.at(-1)!;
              return (
                <g key={s.name}>
                  {type === "area" && <polygon points={`${seg[0][0]},${Y(0)} ${d} ${last[0]},${Y(0)}`} fill={s.color} opacity={0.06} />}
                  <polyline points={d} fill="none" stroke={s.color} strokeWidth={1.25} />
                  <circle cx={last[0]} cy={last[1]} r={2.5} fill={s.color} />
                  {showVals && j < 2 && s.values.map((v, i) => v != null && <text key={i} x={X(i)} y={Y(v) - 8} className="sc-v" textAnchor="middle">{fmt(v, unit)}</text>)}
                  {s.values.map((v, i) => v != null && <circle key={`h${i}`} cx={X(i)} cy={Y(v)} r={8} fill="transparent"><title>{`${s.name} ${L[i]} : ${fmt(v, unit)}`}</title></circle>)}
                </g>
              );
            })}
        {hov != null && <line x1={X(hov)} x2={X(hov)} y1={pt} y2={H - pb} stroke="#d4d4d4" strokeDasharray="3 3" />}
        {hov != null && !isBar && S.map((s) => s.values[hov] != null && <circle key={s.name} cx={X(hov)} cy={Y(s.values[hov]!)} r={3.5} fill="#fff" stroke={s.color} strokeWidth={1.5} />)}
      </svg>
      {hov != null && S.length > 0 && (
        <div className="sc-tip" style={{ left: `${(X(hov) / W) * 100}%`, transform: `translateX(${X(hov) > W * 0.6 ? "calc(-100% - 10px)" : X(hov) < W * 0.25 ? "10px" : "-50%"})` }}>
          <b>{L[hov]}</b>
          {S.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}<em>{s.values[hov] == null ? "—" : fmt(s.values[hov]!, unit)}</em></span>)}
        </div>
      )}
      </div>
      <div className="sc-lg">
        {series.map((s, i) => (
          <button key={s.name} type="button" className={on[i] ? "" : "off"} aria-pressed={on[i]} onClick={() => setOn((o) => o.map((x, k) => (k === i ? !x : x)))}>
            <i style={{ background: s.color }} />{s.name}
          </button>
        ))}
      </div>
    </div>
  );
}
