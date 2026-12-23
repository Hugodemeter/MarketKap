"use client";
import { useMemo, useState } from "react";
import type { Bar } from "@/lib/market/types";
import { money, pct, tone } from "@/lib/format";
import { niceStep, useSize } from "./chartTools";

const PERIODS: [string, number][] = [["1M", 21], ["6M", 126], ["YTD", -1], ["1A", 252], ["5A", 1260], ["Max", 0]];

/** Graphique de cours blanc et fin, avec sélecteur de période et valeur au survol. */
export function MiniPriceChart({ bars, currency }: { bars: Bar[]; currency: string }) {
  const [p, setP] = useState(252);
  const [hov, setHov] = useState<number | null>(null);
  const [box, { w: W, h: H }] = useSize<HTMLDivElement>();
  const data = useMemo(() => {
    if (p === -1) { const y = new Date().getFullYear(); const k = bars.findIndex((b) => b.time >= `${y}-01-01`); return k > 0 ? bars.slice(k - 1) : bars; }
    return p ? bars.slice(-p - 1) : bars;
  }, [bars, p]);
  if (bars.length < 2) return <p className="fw-empty">Historique de cours indisponible.</p>;

  const vals = data.map((b) => b.close);
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || 1;
  const a = lo - pad, z = hi + pad;
  // Graduations rondes ; la marge de droite suit la longueur des montants, pour laisser le plus de place à la courbe.
  const step = niceStep(z - a), dec = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  const ticks: number[] = [];
  for (let k = Math.ceil(a / step); k * step <= z; k++) ticks.push(k * step);
  const T = 12, B = 30, R = Math.max(0, ...ticks.map((t) => money(t, currency, dec).length)) * 7 + 12;
  const nd = W < 520 ? 4 : 5;
  const dates = Array.from({ length: nd }, (_, k) => Math.round((k / (nd - 1)) * (data.length - 1)));
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * (W - R);
  const y = (v: number) => T + (H - T - B) * (1 - (v - a) / (z - a));
  const line = data.map((b, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(b.close).toFixed(1)}`).join("");
  const first = data[0].close, last = data.at(-1)!.close, ch = last / first - 1;
  const col = ch >= 0 ? "#2f9e5b" : "#e5484d";
  const fmtD = (t: string) => new Date(t + "T12:00:00").toLocaleDateString("fr-FR", p && p <= 126 && p !== -1 ? { day: "numeric", month: "short" } : { month: "short", year: "2-digit" });
  const i = hov, cur = i != null ? data[i] : null;
  // Souris ou doigt qui glisse : la date et le cours suivent, en haut du graphique.
  const track = (e: React.PointerEvent) => {
    const f = (e.clientX - e.currentTarget.getBoundingClientRect().left) / (W - R);
    setHov(Math.max(0, Math.min(data.length - 1, Math.round(f * (data.length - 1)))));
  };

  return (
    <div className="mpc">
      <div className="mpc-top">
        <div>
          <b>{money(cur?.close ?? last, currency)}</b>
          {cur ? <span className="fg-tl"> {new Date(cur.time + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</span>
            : <span className={tone(ch)}> {pct(ch)} sur la période</span>}
        </div>
        <nav className="fw-seg sm" aria-label="Période du graphique">
          {PERIODS.map(([l, n]) => <button type="button" key={l} aria-pressed={p === n} onClick={() => setP(n)}>{l}</button>)}
        </nav>
      </div>
      <div className="mpc-plot" ref={box}>
      {W > 0 && <svg width={W} height={H} role="img" aria-label="Évolution du cours" onPointerDown={track} onPointerMove={track} onPointerLeave={() => setHov(null)} onPointerUp={(e) => { if (e.pointerType !== "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}>
        <defs><linearGradient id="mpcg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0E2EFF" stopOpacity=".12" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => <g key={t}><line x1={0} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={W - R + 8} y={y(t)} dy=".32em" className="tick">{money(t, currency, dec)}</text></g>)}
        <path d={`${line}L${x(data.length - 1)},${H - B}L0,${H - B}Z`} fill="url(#mpcg)" />
        <path d={line} fill="none" stroke="#0E2EFF" strokeWidth="1.5" strokeLinejoin="round" />
        {dates.map((k, j) => <text key={j} x={x(k)} y={H - 8} className="tick" textAnchor={j === 0 ? "start" : j === nd - 1 ? "end" : "middle"}>{fmtD(data[k].time)}</text>)}
        {cur && <g><line x1={x(i!)} x2={x(i!)} y1={T} y2={H - B} className="zero" /><circle cx={x(i!)} cy={y(cur.close)} r="5" fill="#0E2EFF" stroke="#fff" strokeWidth="2" /></g>}
      </svg>}
      </div>
    </div>
  );
}
