"use client";
import { useId, useMemo, useState } from "react";
import { money, pct } from "@/lib/format";

type Pt = { time: string; value: number };
const PERIODS: [string, string, string][] = [["Semaine", "1w", "sur une semaine"], ["Mois", "1m", "sur un mois"], ["Année", "1y", "sur un an"], ["5 ans", "5y", "sur 5 ans"], ["YTD", "ytd", "depuis le 1er janvier"], ["Tout", "all", "depuis le début"]];

function since(code: string) {
  const d = new Date();
  if (code === "ytd") return `${d.getFullYear()}-01-01`;
  const days = { "1d": 3, "1w": 7, "1m": 31, "1y": 366, "5y": 1827 }[code];
  return days ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) : "";
}

/** Courbe lissée (Catmull-Rom → Bézier) passant par les points. */
export function smooth(p: [number, number][]) {
  if (p.length < 2) return "";
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c;
    const c1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], c2 = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
  }
  return d;
}

/** En-tête du tableau de bord : valeur du portefeuille, variation sur la période et grande courbe épurée. */
export function PortfolioHero({ points, total, currency, day, dayPct, actions }: {
  points: Pt[]; total: number; currency: string; day: number; dayPct: number | null; actions?: React.ReactNode;
}) {
  const [per, setPer] = useState("1y");
  const [hov, setHov] = useState<number | null>(null);
  const data = useMemo(() => {
    const s = since(per), d = points.filter((p) => p.time >= s);
    const out = d.length >= 2 ? d : points.slice(-2);
    // Au-delà de ~70 points, on échantillonne pour garder une courbe douce.
    const step = Math.max(1, Math.ceil(out.length / 70));
    return out.filter((_, i) => i % step === 0 || i === out.length - 1);
  }, [points, per]);

  const W = 1000, H = 300, PAD = 14;
  const vals = data.map((p) => p.value);
  const lo = Math.min(...vals), hi = Math.max(...vals), rg = hi - lo || Math.max(1, hi * 0.02);
  const xy = data.map((p, i) => [(i / Math.max(1, data.length - 1)) * W, PAD + (H - 2 * PAD) * (1 - (p.value - lo) / rg)] as [number, number]);
  const first = data[0]?.value ?? total, cur = hov != null ? data[hov] : null;
  const shown = cur ? cur.value : total;
  const ch = shown - first, chPct = first ? shown / first - 1 : null;
  const up = ch >= 0, col = up ? "#22a06b" : "#e5484d";
  const hasCurve = data.length >= 2 && total > 0;

  return (
    <section className="ph" aria-label="Valeur du portefeuille">
      <div className="ph-top">
        <div>
          <div className="ph-v">{money(shown, currency)}</div>
          <div className="ph-ch">
            {hasCurve && <span style={{ color: col }}>{up ? "▲" : "▼"} {pct(Math.abs(chPct ?? 0), 2, false)} ({money(Math.abs(ch), currency)})</span>}
            <span className="ph-when">{cur ? new Date(cur.time + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : PERIODS.find(([, c]) => c === per)?.[2]}</span>
          </div>
        </div>
        <div className="ph-today">Aujourd&apos;hui <b className={day >= 0 ? "up" : "dn"}>{day >= 0 ? "▲" : "▼"} {pct(Math.abs(dayPct ?? 0), 2, false)}</b><i className={day >= 0 ? "up" : "dn"} /></div>
      </div>
      <div className="ph-cv">
      {hasCurve ? (
        <svg className="ph-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Évolution de la valeur du portefeuille"
          onMouseLeave={() => setHov(null)} onPointerUp={(e) => { if (e.pointerType !== "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}
          onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHov(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))))); }} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHov(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))))); }}>
          <path d={smooth(xy)} fill="none" stroke="#0E2EFF" strokeWidth="1.25" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
          {hov != null && <line x1={xy[hov][0]} x2={xy[hov][0]} y1={0} y2={H} stroke="#d9d9d9" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
      ) : <div className="ph-empty">La courbe apparaîtra dès votre première action ajoutée.</div>}
      {hasCurve && <span className="ph-dot" style={{ top: `${(xy[hov ?? xy.length - 1][1] / H) * 100}%`, left: `${(xy[hov ?? xy.length - 1][0] / W) * 100}%`, background: "#0E2EFF" }} />}
      </div>
      <nav className="ph-tabs" aria-label="Période">
        {PERIODS.map(([l, c]) => <button key={c} type="button" aria-pressed={per === c} onClick={() => { setPer(c); setHov(null); }}>{l}</button>)}
      </nav>
      {actions && <div className="ph-act">{actions}</div>}
    </section>
  );
}

const SHORT: [string, string][] = [["1J", "1d"], ["1S", "1w"], ["1M", "1m"], ["YTD", "ytd"], ["1A", "1y"], ["Max", "all"]];
const SHORT_LABEL: Record<string, string> = { "1d": "aujourd'hui", "1w": "sur une semaine", "1m": "sur un mois", ytd: "depuis le 1er janvier", "1y": "sur un an", all: "depuis le début" };

/** Carte « solde » compacte : valeur, variation du jour et de la période, petite courbe et actions. */
export function BalanceCard({ curves, perfs, total, currency, dayEur, actions }: {
  curves: Record<string, Pt[]>; perfs: Record<string, number | null>; total: number; currency: string; dayEur?: number; actions?: React.ReactNode;
}) {
  const dayPct = perfs["1d"] ?? null;
  const grad = useId(); // la carte est rendue deux fois (ordinateur et téléphone)
  const [per, setPer] = useState("1y");
  const [unit, setUnit] = useState<"pct" | "eur">("pct");
  const [hov, setHov] = useState<number | null>(null);
  // Courbe de la période : moyenne simple des performances des actions (calculée côté serveur, stats.ts).
  const data = useMemo(() => {
    const out = curves[per] ?? [];
    const step = Math.max(1, Math.ceil(out.length / 60));
    return out.filter((_, i) => i % step === 0 || i === out.length - 1);
  }, [curves, per]);
  const W = 600, H = 120, PAD = 8;
  const vals = data.map((p) => p.value);
  const lo = Math.min(...vals), hi = Math.max(...vals), rg = hi - lo || Math.max(1, hi * 0.02);
  const xy = data.map((p, i) => [(i / Math.max(1, data.length - 1)) * W, PAD + (H - 2 * PAD) * (1 - (p.value - lo) / rg)] as [number, number]);
  const first = data[0]?.value ?? total, cur = hov != null ? data[hov] : null;
  const shown = cur ? cur.value : total;
  // Variation de la période choisie (1J : variation du jour des cours ; sinon : depuis le premier point de la période).
  const isDay = per === "1d" && !cur;
  const chPct = isDay ? dayPct : !cur ? perfs[per] ?? null : first ? shown / first - 1 : null;
  const chEur = isDay ? (dayPct != null ? total - total / (1 + dayPct) : dayEur ?? null) : shown - first;
  const up = (unit === "eur" ? chEur ?? 0 : chPct ?? 0) >= 0, col = up ? "#22a06b" : "#e5484d";
  const hasCurve = data.length >= 2 && total > 0;
  const path = smooth(xy);
  const label = cur?.time === "veille" ? "à la clôture d'hier" : cur ? `au ${new Date(cur.time + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}` : SHORT_LABEL[per];
  const val = unit === "eur" ? chEur : chPct;
  return (
    <section className="bal" aria-label="Valeur du portefeuille">
      <div className="bal-hd">
        <span className="bal-l">Valeur du portefeuille</span>
        <nav className="seg" aria-label="Période">{SHORT.map(([l, c]) => <button key={c} type="button" aria-pressed={per === c} onClick={() => { setPer(c); setHov(null); }}>{l}</button>)}</nav>
      </div>
      <div className="bal-v">{money(shown, currency)}</div>
      <div className="bal-ch">
        {val != null && Number.isFinite(val) && (total > 0 || isDay) ? (
          <button type="button" className="bal-tg" onClick={() => setUnit(unit === "pct" ? "eur" : "pct")} title="Afficher en € ou en %">
            <span className={up ? "up" : "dn"}>{up ? "▲" : "▼"} {unit === "eur" ? money(Math.abs(val), currency) : pct(Math.abs(val), 2, false)}</span> <span className="bal-when">{label}</span>
          </button>
        ) : null}
      </div>
      <div className="bal-ft">
        {actions && <div className="bal-act">{actions}</div>}
        <div className="bal-cv">
          {hasCurve ? (
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Évolution de la valeur du portefeuille"
              onMouseLeave={() => setHov(null)} onPointerUp={(e) => { if (e.pointerType !== "mouse") setHov(null); }} onPointerCancel={() => setHov(null)}
              onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHov(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))))); }} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHov(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))))); }}>
              <defs><linearGradient id={grad} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0E2EFF" stopOpacity=".12" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient></defs>
              <path d={`${path}L${W},${H}L0,${H}Z`} fill={`url(#${grad})`} />
              <path d={path} fill="none" stroke="#0E2EFF" strokeWidth="1.25" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
              {hov != null && <line x1={xy[hov][0]} x2={xy[hov][0]} y1={0} y2={H} stroke="#d9d9d9" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
            </svg>
          ) : <div className="ph-empty" style={{ height: 90 }}>La courbe apparaîtra avec votre première action.</div>}
          {hasCurve && <span className="ph-dot" style={{ top: `${(xy[hov ?? xy.length - 1][1] / H) * 100}%`, left: `${(xy[hov ?? xy.length - 1][0] / W) * 100}%`, background: "#0E2EFF" }} />}
        </div>
      </div>
    </section>
  );
}
