"use client";
import { useMemo, useState } from "react";
import type { Bar } from "@/lib/market/types";
import { money, pct } from "@/lib/format";
import { useSize } from "./chartTools";

const PERIODS: [string, number][] = [["1M", 21], ["6M", 126], ["YTD", -1], ["1A", 252], ["5A", 1260], ["Max", 0]];

/**
 * Grande courbe de cours sur le modèle choisi par Hugo (23/12) : trait épais, sans grille ni axe, verte si l'action monte
 * sur la période, rouge si elle baisse ; pointillés au niveau du cours de départ. Le doigt ou la souris donne prix et date.
 */
export function MiniPriceChart({ bars, currency }: { bars: Bar[]; currency: string }) {
  const [p, setP] = useState(252);
  const [hov, setHov] = useState<number | null>(null);
  const [box, { w: W, h: H }] = useSize<HTMLDivElement>();
  const data = useMemo(() => {
    if (p === -1) { const y = new Date().getFullYear(); const k = bars.findIndex((b) => b.time >= `${y}-01-01`); return k > 0 ? bars.slice(k - 1) : bars; }
    return p ? bars.slice(-p - 1) : bars;
  }, [bars, p]);
  if (bars.length < 2) return <p className="fw-empty">Historique de cours indisponible.</p>;

  // Longues périodes : au plus un point tous les 2 px environ, sinon le trait épais devient une tache.
  const every = Math.max(1, Math.ceil(data.length / Math.max(W / 1.6, 160)));
  const pts = data.filter((_, k) => (data.length - 1 - k) % every === 0 || k === 0);
  const vals = pts.map((b) => b.close), first = vals[0];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const T = 16, B = 16, R = 24;
  const x = (k: number) => (k / Math.max(1, pts.length - 1)) * (W - R);
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const line = pts.map((b, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(b.close).toFixed(1)}`).join("");
  const up = data.at(-1)!.close >= first;
  // Prix lu : celui du doigt ou de la souris, sinon le dernier ; l'écart est toujours calculé depuis le début de la période.
  const cur = hov != null ? pts[Math.min(hov, pts.length - 1)] : null, shown = cur ?? data.at(-1)!, ch = shown.close / first - 1;
  const track = (e: React.PointerEvent) => {
    const f = (e.clientX - e.currentTarget.getBoundingClientRect().left) / (W - R);
    setHov(Math.max(0, Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))));
  };

  return (
    <div className={`mpc ${up ? "is-up" : "is-dn"}`}>
      <div className="mpc-top">
        <div className="mpc-px">
          <b>{money(shown.close, currency)}</b>
          <span className={ch >= 0 ? "up" : "dn"}>{ch >= 0 ? "▲" : "▼"} {pct(Math.abs(ch), 2, false)}</span>
          <small>{cur ? new Date(cur.time + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "sur la période"}</small>
        </div>
        <nav className="mpc-per" aria-label="Période du graphique">
          {PERIODS.map(([l, n]) => <button type="button" key={l} aria-pressed={p === n} onClick={() => { setP(n); setHov(null); }}>{l}</button>)}
        </nav>
      </div>
      <div className="mpc-plot" ref={box}>
        {W > 0 && <svg width={W} height={H} role="img" aria-label="Évolution du cours" onPointerDown={track} onPointerMove={track} onPointerLeave={() => setHov(null)} onPointerUp={(e) => { if (e.pointerType !== "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}>
          <line x1={0} x2={W - R} y1={y(first)} y2={y(first)} className="mpc-ref" />
          <path d={line} className="mpc-line" />
          {cur && <g><line x1={x(hov!)} x2={x(hov!)} y1={0} y2={H} className="mpc-cur" /><circle cx={x(hov!)} cy={y(cur.close)} r="8" className="mpc-dot" /></g>}
        </svg>}
      </div>
    </div>
  );
}
