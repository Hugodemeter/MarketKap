"use client";
import { useEffect, useRef, useState } from "react";
import { cagr, type Metric } from "@/lib/analysis";
import { compact, money, num, pct, tone } from "@/lib/format";

type Fmt = (m: Metric, v: number | null) => string;

/** Histogramme annuel ; au survol (ou au clavier), affiche l'année, la valeur et l'évolution sur un an. */
function Bars({ m, years, show, big }: { m: Metric; years: number[]; show: Fmt; big?: boolean }) {
  const [hov, setHov] = useState<number | null>(null);
  const vals = m.values.map((v) => v ?? 0);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), rg = hi - lo || 1, z = (-lo / rg) * 100;
  const i = hov ?? (big ? vals.length - 1 : null);
  const prev = i != null && i > 0 ? m.values[i - 1] : null, cur = i != null ? m.values[i] : null;
  const yoy = m.unit === "pct" ? (cur != null && prev != null ? cur - prev : null) : cur != null && prev != null && prev > 0 && cur > 0 ? cur / prev - 1 : null;
  return (
    <div className={`fbars${big ? " big" : ""}`} onMouseLeave={() => setHov(null)}>
      <div className="bars" role="img" aria-label={`${m.label} par exercice`}>
        <span className="z" style={{ bottom: `${z}%` }} />
        {vals.map((v, k) => (
          <div key={years[k]} onMouseEnter={() => setHov(k)} className={k === i ? "on" : undefined}>
            <i style={{ bottom: `${v >= 0 ? z : z - (-v / rg) * 100}%`, height: `${Math.max(0.5, (Math.abs(v) / rg) * 100)}%` }} />
            {big && <span className="yl">{years[k]}</span>}
          </div>
        ))}
        {i != null && (
          <div className="tip" style={{ left: `${((i + 0.5) / vals.length) * 100}%` }} role="status">
            <span className="mute">{years[i]}</span>
            <b>{show(m, cur)}</b>
            {yoy != null && <span className={tone(yoy)}>{m.unit === "pct" ? `${yoy >= 0 ? "+" : ""}${num(yoy * 100, 1)} pts` : pct(yoy)} sur un an</span>}
          </div>
        )}
      </div>
      {!big && <div className="yrs"><span>{years[0]}</span><span>{years.at(-1)}</span></div>}
    </div>
  );
}

/** Données financières : grille de mini-graphiques ; « Agrandir » ouvre une vue détaillée navigable. */
export function Fundamentals({ metrics, years, currency }: { metrics: Metric[]; years: number[]; currency: string }) {
  const show: Fmt = (m, v) =>
    v == null ? "—" : m.unit === "pct" ? pct(v, 1, false) : m.unit === "perShare" ? money(v, currency) : m.unit === "count" ? compact(v) : compact(v, currency);
  const [open, setOpen] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open != null && !d.open) d.showModal();
    if (open == null && d.open) d.close();
  }, [open]);

  const go = (step: number) => setOpen((o) => (o == null ? o : (o + step + metrics.length) % metrics.length));
  const sum = (m: Metric) => {
    const vals = m.values.map((v) => v ?? 0);
    const span = Math.min(10, vals.length - 1);
    const known = m.values.filter((v): v is number => v != null);
    return { span, g: m.growth ? cagr(vals, span) : null, mean: known.length ? known.reduce((a, b) => a + b, 0) / known.length : null };
  };
  const M = open != null ? metrics[open] : null;

  return (
    <>
      <div className="cards">
        {metrics.map((m, k) => {
          const { span, g, mean } = sum(m);
          return (
            <div className="panel card" key={m.key}>
              <div className="hd"><h3>{m.label}</h3><button type="button" className="x zoom" onClick={() => setOpen(k)} aria-label={`Agrandir ${m.label}`} title="Agrandir">⤢</button></div>
              <div className="hd">
                <b>{show(m, m.values.at(-1) ?? null)}</b>
                {m.growth ? <span className={`sm ${tone(g)}`}>{g == null ? "—" : `${pct(g)} /an sur ${span} ans`}</span> : <span className="sm mute">moy. {show(m, mean)}</span>}
              </div>
              <Bars m={m} years={years} show={show} />
            </div>
          );
        })}
      </div>
      <p className="note">Exercices annuels publiés {years[0]}–{years.at(-1)}, en {currency}. Survolez les barres pour lire chaque année ; cliquez sur ⤢ pour agrandir et naviguer.</p>

      <dialog ref={dlg} className="modal wide" aria-label="Données financières en détail" onClose={() => setOpen(null)} onClick={(e) => { if (e.target === dlg.current) setOpen(null); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); }}>
        {M && (() => {
          const { span, g, mean } = sum(M);
          return (
            <div className="modal-in">
              <div className="phd" style={{ gap: 14, flexWrap: "wrap" }}>
                <div className="fnav">
                  <button type="button" className="btn" onClick={() => go(-1)} aria-label="Indicateur précédent">←</button>
                  <select value={open ?? 0} onChange={(e) => setOpen(Number(e.target.value))} aria-label="Indicateur" style={{ minWidth: 220 }}>
                    {metrics.map((m, k) => <option key={m.key} value={k}>{m.label}</option>)}
                  </select>
                  <button type="button" className="btn" onClick={() => go(1)} aria-label="Indicateur suivant">→</button>
                </div>
                <button type="button" className="x" onClick={() => setOpen(null)} aria-label="Fermer">✕</button>
              </div>
              <div className="hd" style={{ display: "flex", gap: 18, alignItems: "baseline", flexWrap: "wrap", margin: "6px 0 18px" }}>
                <h2 style={{ margin: 0 }}>{M.label}</h2>
                <b style={{ fontSize: 26 }}>{show(M, M.values.at(-1) ?? null)}</b>
                {M.growth ? <span className={tone(g)}>{g == null ? "—" : `${pct(g)} par an sur ${span} ans`}</span> : <span className="mute">moyenne {show(M, mean)}</span>}
              </div>
              <Bars key={M.key} m={M} years={years} show={show} big />
              <div className="scroll" style={{ marginTop: 36 }}>
                <table className="ftab">
                  <thead><tr><th></th>{years.map((y) => <th key={y}>{y}</th>)}</tr></thead>
                  <tbody><tr><th>{M.label}</th>{M.values.map((v, k) => <td key={years[k]}>{show(M, v)}</td>)}</tr></tbody>
                </table>
              </div>
              <p className="note">Flèches ← → du clavier pour passer d&apos;un indicateur à l&apos;autre.</p>
            </div>
          );
        })()}
      </dialog>
    </>
  );
}
