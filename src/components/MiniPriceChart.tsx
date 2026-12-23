"use client";
import { useId, useMemo, useState } from "react";
import type { Bar } from "@/lib/market/types";
import { money, pct } from "@/lib/format";
import { smooth } from "./PortfolioHero";
import { useSize } from "./chartTools";

const PERIODS: [string, number, string][] = [["1M", 21, "sur un mois"], ["6M", 126, "sur 6 mois"], ["YTD", -1, "depuis le 1er janvier"], ["1A", 252, "sur un an"], ["5A", 1260, "sur 5 ans"], ["Max", 0, "depuis le début"]];

/**
 * Courbe de cours de l'Aperçu, dans le style de la carte « Valeur du portefeuille » de l'accueil : petite, lissée, trait fin.
 * Elle reste noire (choix de Hugo). Le doigt ou la souris donne prix et date.
 */
export function MiniPriceChart({ bars, currency }: { bars: Bar[]; currency: string }) {
  const grad = useId();
  const [p, setP] = useState(252);
  const [hov, setHov] = useState<number | null>(null);
  const [box, { w: W, h: H }] = useSize<HTMLDivElement>();
  const data = useMemo(() => {
    if (p === -1) { const y = new Date().getFullYear(); const k = bars.findIndex((b) => b.time >= `${y}-01-01`); return k > 0 ? bars.slice(k - 1) : bars; }
    return p ? bars.slice(-p - 1) : bars;
  }, [bars, p]);
  if (bars.length < 2) return <p className="fw-empty">Historique de cours indisponible.</p>;

  // Au plus un point tous les 9 px environ, comme sur l'accueil : la courbe reste douce.
  const every = Math.max(1, Math.ceil(data.length / Math.max(W / 9, 40)));
  const pts = data.filter((_, k) => (data.length - 1 - k) % every === 0 || k === 0);
  const vals = pts.map((b) => b.close), lo = Math.min(...vals), hi = Math.max(...vals), first = vals[0];
  const R = 6, x = (k: number) => (k / Math.max(1, pts.length - 1)) * (W - R), y = (v: number) => 10 + (H - 20) * (1 - (v - lo) / (hi - lo || 1));
  const line = smooth(pts.map((b, k) => [x(k), y(b.close)]));
  // Prix lu : celui du doigt ou de la souris, sinon le dernier ; l'écart est toujours calculé depuis le début de la période.
  const at = hov != null ? Math.min(hov, pts.length - 1) : pts.length - 1, cur = hov != null ? pts[at] : null, shown = pts[at], ch = shown.close / first - 1;
  const track = (e: React.PointerEvent) => {
    const f = (e.clientX - e.currentTarget.getBoundingClientRect().left) / (W - R);
    setHov(Math.max(0, Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))));
  };

  return (
    <div className="mpc">
      <div className="bal-hd">
        <span className="bal-l">Cours de l&apos;action</span>
        <nav className="seg" aria-label="Période du graphique">
          {PERIODS.map(([l, n]) => <button type="button" key={l} aria-pressed={p === n} onClick={() => { setP(n); setHov(null); }}>{l}</button>)}
        </nav>
      </div>
      <div className="bal-v">{money(shown.close, currency)}</div>
      <div className="bal-ch">
        <span className={ch >= 0 ? "up" : "dn"}>{ch >= 0 ? "▲" : "▼"} {pct(Math.abs(ch), 2, false)}</span>
        {cur && <span className="mpc-tp">{money(shown.close, currency)}</span>}
        <span className="bal-when">{cur ? `au ${new Date(cur.time + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}` : PERIODS.find(([, n]) => n === p)?.[2]}</span>
      </div>
      <div className="mpc-plot" ref={box}>
        {W > 0 && <svg width={W} height={H} role="img" aria-label="Évolution du cours" onPointerDown={track} onPointerMove={track} onPointerLeave={() => setHov(null)} onPointerUp={(e) => { if (e.pointerType !== "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}>
          <defs><linearGradient id={grad} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#080B18" stopOpacity=".09" /><stop offset="1" stopColor="#080B18" stopOpacity="0" /></linearGradient></defs>
          <path d={`${line}L${x(pts.length - 1)},${H}L0,${H}Z`} fill={`url(#${grad})`} />
          <path d={line} className="mpc-line" />
          {cur && <line x1={x(at)} x2={x(at)} y1={0} y2={H} className="mpc-cur" />}
          <circle cx={x(at)} cy={y(shown.close)} r="5" className="mpc-dot" />
        </svg>}
      </div>
    </div>
  );
}
