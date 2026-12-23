"use client";
import Link from "next/link";
import { useState } from "react";
import { useSize } from "./chartTools";

/**
 * Graphique au-dessus d'un tableau (façon Stock Analysis) : légende cliquable, aires, barres ou courbes, 5 ans / 10 ans / Max.
 * Les périodes arrivent du plus ancien au plus récent (TTM en dernier). Un compte gratuit ne reçoit que 5 ans :
 * 10 ans et Max renvoient alors vers Premium.
 */
export type ChartSeries = { name: string; color: string; values: (number | null)[]; on?: boolean; /** Nom court pour l'étiquette de fin. */ short?: string };

const fr = (v: number, d: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
function fmt(v: number, unit: "money" | "pct") {
  if (unit === "pct") return `${fr(v * 100, 1)} %`;
  const a = Math.abs(v);
  if (a >= 1e12) return `${fr(v / 1e12, 2)} T`;
  if (a >= 1e9) return `${fr(v / 1e9, a >= 1e11 ? 0 : 1)} Md`;
  if (a >= 1e6) return `${fr(v / 1e6, a >= 1e8 ? 0 : 1)} M`;
  return fr(v, 0);
}
type Mode = "area" | "bar" | "line";
const MODES: [Mode, string, string][] = [["area", "Aires", "M2 13l4-5 3 2 5-7v10z"], ["bar", "Barres", "M3 13V8M8 13V3M13 13V6"], ["line", "Courbes", "M2 10c3-9 5 5 7 1s3-6 5-5"]];
/** Pas « rond » (1, 2, 2,5 ou 5 × 10^n) pour quatre graduations environ. */
function niceStep(span: number) {
  const r = span / 4 || 1, e = 10 ** Math.floor(Math.log10(r)), f = r / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}
function tick(v: number, unit: "money" | "pct") {
  if (!v) return "0";
  const f = (x: number) => x.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  if (unit === "pct") return `${f(v * 100)} %`;
  const a = Math.abs(v);
  return a >= 1e12 ? `${f(v / 1e12)} T` : a >= 1e9 ? `${f(v / 1e9)} Md` : a >= 1e6 ? `${f(v / 1e6)} M` : f(v);
}
/** Texte blanc sur une couleur soutenue, noir sur une couleur claire. */
const dark = (c: string) => (parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) > 330 ? "sc-tag k" : "sc-tag");
/** Barre au bout légèrement arrondi (en haut si positive, en bas si négative). */
function bar(x: number, w: number, y0: number, y1: number) {
  const r = Math.min(w / 2, 4, Math.abs(y1 - y0)), d = y1 <= y0 ? 1 : -1;
  return `M${x},${y0}V${y1 + d * r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + d * r}V${y0}Z`;
}

export function SectionChart({ title, labels, series, unit, nested, start = "area", step, full, currency }: {
  title: string; labels: string[]; series: ChartSeries[]; unit: "money" | "pct";
  /** En barres : une seule barre par période, chaque part dans la précédente ; sinon barres côte à côte. */ nested?: boolean;
  /** Dessin affiché à l'ouverture. */ start?: Mode;
  /** Périodes par an (1 en annuel, 4 en trimestriel). */ step: number; /** false = compte gratuit (5 ans seulement). */ full: boolean; currency: string;
}) {
  const [range, setRange] = useState<5 | 10 | 0>(5);
  const [mode, setMode] = useState<Mode>(start);
  const [on, setOn] = useState(series.map((s) => s.on !== false));
  const [hov, setHov] = useState<number | null>(null);
  const [box, { w: W, h: H }] = useSize<HTMLDivElement>();
  const hasTtm = labels.at(-1) === "TTM" || labels.at(-1) === "Latest";
  const periods = labels.length - (hasTtm ? 1 : 0);
  const from = periods - (range ? Math.min(periods, range * step) : periods);
  const L = labels.slice(from), n = L.length;
  const S = series.map((s, i) => ({ ...s, values: s.values.slice(from), on: on[i] })).filter((s) => s.on && s.values.some((v) => v != null));

  const vals = S.flatMap((s) => s.values.filter((v): v is number => v != null));
  const lo0 = Math.min(0, ...vals), hi0 = Math.max(0, ...vals), st = niceStep(hi0 - lo0);
  const lo = lo0 < 0 ? lo0 - (hi0 - lo0) * 0.1 : 0, hi = Math.ceil((hi0 + (hi0 - lo0) * 0.06) / st) * st || st;
  const ticks = Array.from({ length: Math.floor((hi - lo) / st + 1e-6) + 1 }, (_, i) => hi - i * st);
  // Dessin en pixels écran ; à droite, l'échelle et l'étiquette de la dernière valeur de chaque série.
  const small = W < 520, pt = 14, pb = 28, R = small ? 62 : 104, PW = Math.max(W - R, 1), bars = mode === "bar";
  const gapX = bars ? PW / Math.max(n, 1) : PW / Math.max(n - 1, 1);
  const X = (i: number) => (bars ? gapX * (i + 0.5) : n < 2 ? PW / 2 : gapX * i);
  const Y = (v: number) => pt + ((hi - v) / (hi - lo || 1)) * (H - pt - pb);
  const every = Math.max(1, Math.ceil((L.some((l) => l.length > 6) ? 66 : 46) / gapX));
  const shown = (i: number) => (n - 1 - i) % every === 0;
  const anchor = (i: number) => (bars || (i > 0 && i < n - 1) ? "middle" : i ? "end" : "start") as "start" | "middle" | "end";
  // Un tronçon par suite de valeurs connues : une période absente laisse un trou au lieu d'une fausse valeur.
  const runs = (v: (number | null)[]) => v.reduce<[number, number][][]>((a, x, i) => { if (x == null) a.push([]); else a[a.length - 1].push([X(i), Y(x)]); return a; }, [[]]).filter((r) => r.length);
  const path = (r: [number, number][]) => r.map(([x, y], k) => `${k ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

  // Étiquettes de fin, écartées les unes des autres et gardées dans le cadre.
  const th = small ? 20 : 34;
  const tags = S.flatMap((s) => { const v = s.values.findLast((x) => x != null); return v == null ? [] : [{ s, v, y: Y(v) }]; }).sort((a, b) => a.y - b.y);
  tags.forEach((t, i) => { t.y = Math.max(t.y, i ? tags[i - 1].y + th + 2 : th / 2); });
  for (let i = tags.length - 1; i >= 0; i--) tags[i].y = Math.min(tags[i].y, i < tags.length - 1 ? tags[i + 1].y - th - 2 : H - pb - th / 2 + 10);

  const cols = nested ? 1 : Math.max(S.length, 1), bw = Math.min((gapX * (nested ? 0.5 : 0.66)) / cols, nested ? 46 : 30);
  // Montants écrits sur les points, sans jamais se toucher ; la dernière valeur est déjà dans l'étiquette de fin.
  const put: [number, number, number][] = [];
  const marks = L.map((_, i) => i).reverse().filter((i) => shown(i) && (i < n - 1 || (bars && gapX >= 40))).flatMap((i) =>
    S.flatMap((s) => (s.values[i] == null ? [] : [{ s, v: s.values[i]! }])).sort((a, b) => b.v - a.v).flatMap(({ s, v }, j) => {
      if (bars && nested && j) return [];
      const t = fmt(v, unit), w = t.length * (small ? 5.5 : 6.6), k = S.indexOf(s);
      const x = Math.max(w / 2 + 1, X(i) + (bars && !nested ? (k - (S.length - 1) / 2) * bw : 0)), y = v < 0 ? Y(v) + 15 : Math.max(Y(v) - 8, 11);
      if (y > H - pb + 2 || put.some(([a, b, c]) => Math.abs(b - y) < 14 && Math.abs(a - x) < (c + w) / 2 + 1)) return [];
      put.push([x, y, w]);
      return [{ key: `${s.name}${i}`, x, y, t }];
    }));

  // Souris ou doigt qui glisse : la valeur suit (touch-action: pan-y laisse le défilement vertical de la page).
  // Au doigt, la période touchée reste sélectionnée ; un défilement de la page l'annule.
  const track = (e: React.PointerEvent) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setHov(n ? Math.max(0, Math.min(n - 1, Math.round(bars ? x / gapX - 0.5 : x / gapX))) : null);
  };
  return (
    <div className="sc">
      <div className="sc-hd">
        <h3>{title}</h3>
        <div className="sc-ctl">
          {([5, 10, 0] as const).map((r) => full
            ? <button key={r} type="button" aria-pressed={range === r} onClick={() => { setRange(r); setHov(null); }}>{r ? `${r} ans` : "Max"}</button>
            : r === 5 ? <button key={r} type="button" aria-pressed>5 ans</button>
            : <Link key={r} href="/abonnement/choix?offre=premium" title="Réservé aux membres Premium">{r ? `${r} ans` : "Max"} 🔒</Link>)}
          <span className="sc-sep" />
          {MODES.map(([m, l, d]) => (
            <button key={m} type="button" className="sc-ic" aria-label={l} title={l} aria-pressed={mode === m} onClick={() => setMode(m)}>
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden><path d={d} fill={m === "area" ? "currentColor" : "none"} fillOpacity=".25" stroke="currentColor" strokeWidth={m === "bar" ? 2.4 : 1.6} strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          ))}
        </div>
      </div>
      <div className="sc-plot" ref={box} onPointerDown={track} onPointerMove={track} onPointerLeave={(e) => { if (e.pointerType === "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}>
      {W > 0 && <svg width={W} height={H} role="img" aria-label={`${title}, en ${unit === "pct" ? "pourcentage" : currency}`}>
        {ticks.map((t) => <g key={t}>
          <line x1={0} x2={PW} y1={Y(t)} y2={Y(t)} className={Math.abs(t) < st / 1e6 ? "sc-grid sc-base" : "sc-grid"} />
          {!tags.some((g) => Math.abs(g.y - Y(t)) < th / 2 + 7) && <text x={PW + 10} y={Y(t) + 4} className="sc-x">{tick(t, unit)}</text>}
        </g>)}
        {L.map((l, i) => shown(i) && <text key={i} x={bars ? Math.max(l.length * 3.4, Math.min(PW - l.length * 3.4 + 8, X(i))) : X(i)} y={H - 7} className="sc-x" textAnchor={anchor(i)}>{l}</text>)}
        {bars ? L.map((_, i) => {
          const col = S.map((s, j) => ({ s, v: s.values[i], x: X(i) - (bw * cols) / 2 + (nested ? 0 : j * bw) })).filter((b): b is typeof b & { v: number } => b.v != null);
          // Barres emboîtées : la plus grande derrière, pour qu'aucune part ne soit cachée.
          if (nested) col.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
          return <g key={i} className={hov != null && hov !== i ? "sc-dim" : undefined}>{col.map((b) => <path key={b.s.name} d={bar(b.x + (nested ? 0 : 1), Math.max(bw - (nested ? 0 : 2), 1), Y(0), Y(b.v))} fill={b.s.color} />)}</g>;
        }) : S.map((s) => runs(s.values).map((r, j) => <g key={`${s.name}${j}`}>
          {mode === "area" && r.length > 1 && <path d={`${path(r)}L${r[r.length - 1][0]},${Y(0)}L${r[0][0]},${Y(0)}Z`} fill={s.color} fillOpacity={0.2} />}
          <path d={path(r)} className="sc-line" stroke={s.color} />
          {r.length === 1 && <circle cx={r[0][0]} cy={r[0][1]} r="3" fill={s.color} />}
        </g>))}
        {hov != null && !bars && <g><line x1={X(hov)} x2={X(hov)} y1={pt} y2={H - pb} className="sc-cur" />{S.map((s) => s.values[hov] != null && <circle key={s.name} cx={X(hov)} cy={Y(s.values[hov]!)} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />)}</g>}
        {hov == null && marks.map((m) => <text key={m.key} x={m.x} y={m.y} className="sc-v" textAnchor="middle">{m.t}</text>)}
        {tags.map(({ s, v, y }) => <g key={s.name}>
          <rect x={PW + 4} y={y - th / 2} width={R - 4} height={th} rx="6" fill={s.color} />
          {small ? <text x={PW + R / 2 + 2} y={y + 4} textAnchor="middle" className={dark(s.color)}>{fmt(v, unit)}</text>
            : <><text x={PW + 12} y={y - 3} className={dark(s.color)}>{s.name.length > 14 ? s.short ?? s.name.slice(0, 13) + "…" : s.name}</text><text x={PW + 12} y={y + 11} className={`${dark(s.color)} b`}>{fmt(v, unit)}</text></>}
        </g>)}
      </svg>}
      {hov != null && S.length > 0 && (
        <div className="sc-tip" style={X(hov) > PW / 2 ? { right: W - X(hov) + 12 } : { left: X(hov) + 12 }}>
          <b>{L[hov]}</b>
          {S.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}<em>{s.values[hov] == null ? "—" : fmt(s.values[hov]!, unit)}</em></span>)}
        </div>
      )}
      </div>
      <div className="sc-lg">
        {series.map((s, i) => s.values.some((v) => v != null) && (
          <button key={s.name} type="button" className={on[i] ? "" : "off"} aria-pressed={on[i]} onClick={() => setOn((o) => o.map((x, j) => (j === i ? !x : x)))}>
            <i style={{ background: s.color }} />{s.name}
          </button>
        ))}
      </div>
    </div>
  );
}
