"use client";
import { useEffect, useMemo, useState } from "react";
import { dcf } from "@/lib/analysis";
import { money, pct } from "@/lib/format";

type In = { fcf0: number; g1: number; g2: number; r: number; exit: number };

/** Calculateur de valeur intrinsèque. Hypothèses en %, mémorisées par action dans le navigateur. */
export function Dcf({ symbol, price, currency, fcf0, histGrowth }: { symbol: string; price: number; currency: string; fcf0: number; histGrowth: number | null }) {
  const g0 = Math.max(0.02, Math.min(0.25, histGrowth ?? 0.06));
  const base: In = { fcf0: +fcf0.toFixed(2), g1: +(g0 * 100).toFixed(1), g2: +(g0 * 50).toFixed(1), r: 9, exit: 18 };
  const key = `boussole.dcf.${symbol}`;
  const [v, setV] = useState<In>(base);
  useEffect(() => {
    try { const s = localStorage.getItem(key); if (s) setV({ ...base, ...JSON.parse(s) }); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = (k: keyof In, x: number) => setV((o) => { const n = { ...o, [k]: x }; try { localStorage.setItem(key, JSON.stringify(n)); } catch {} return n; });
  const res = useMemo(() => dcf({ fcf0: v.fcf0, g1: v.g1 / 100, g2: v.g2 / 100, r: v.r / 100, exit: v.exit }), [v]);
  const up = res.value / price - 1, mx = Math.max(res.value, price);
  const scen = (k: number, m: number) => { set("g1", +(g0 * 100 * k).toFixed(1)); set("g2", +(g0 * 50 * k).toFixed(1)); set("exit", m); };
  const fields: [keyof In, string][] = [["fcf0", `FCF par action actuel (${currency})`], ["g1", "Croissance années 1–5 (%)"], ["g2", "Croissance années 6–10 (%)"], ["r", "Taux d'actualisation (%)"], ["exit", "Multiple de sortie (P/FCF)"]];

  if (!(fcf0 > 0)) return <p className="panel">Le free cash flow par action du dernier exercice est négatif ou nul : un DCF sur les flux de trésorerie n&apos;a pas de sens ici.</p>;
  return (
    <div className="dcf">
      <div className="panel">
        <h2>Hypothèses</h2>
        <div className="row">
          {fields.map(([k, l]) => (
            <label key={k} style={{ flex: "1 1 45%" }}>{l}
              <input id={`dcf-${k}`} type="number" step="any" value={Number.isFinite(v[k]) ? v[k] : ""} onChange={(e) => set(k, parseFloat(e.target.value))} />
            </label>
          ))}
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="ghost" onClick={() => scen(0.6, 14)}>Pessimiste</button>
          <button className="ghost" onClick={() => scen(1, 18)}>Central</button>
          <button className="ghost" onClick={() => scen(1.35, 22)}>Optimiste</button>
          <button className="x" onClick={() => { setV(base); try { localStorage.removeItem(key); } catch {} }}>Réinitialiser</button>
        </div>
        <p className="note">Point de départ : croissance historique du FCF par action sur 5 ans ({histGrowth == null ? "non calculable" : pct(histGrowth)}), bornée entre 2 % et 25 %.</p>
      </div>
      <div className="panel">
        <h2>Valeur intrinsèque estimée</h2>
        <div className="big">{money(res.value, currency)}</div>
        <p className={up >= 0 ? "up" : "dn"} style={{ margin: "8px 0 0", fontWeight: 600 }}>
          {up >= 0 ? "Potentiel de " : "Surévaluation de "}{pct(Math.abs(up), 0, false)} par rapport au cours
        </p>
        <div className="gauge">
          {([["Cours actuel", price], ["Valeur estimée", res.value], ["Prix cible (−25 %)", res.value * 0.75]] as const).map(([l, x]) => (
            <div className="r" key={l}><span>{l}</span><span><i style={{ width: `${Math.max(0, (x / mx) * 100)}%` }} /></span><span>{money(x, currency)}</span></div>
          ))}
        </div>
        <p className="note">Flux actualisés sur 10 ans : {money(res.pv, currency)} · valeur terminale actualisée : {money(res.tv, currency)} ({pct(res.tv / res.value, 0, false)} du total).</p>
      </div>
    </div>
  );
}
