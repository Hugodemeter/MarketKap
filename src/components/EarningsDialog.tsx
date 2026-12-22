"use client";
import { useRef, useState } from "react";
import type { Earning } from "@/lib/market/types";
import { compact, money, pct, tone } from "@/lib/format";
import { openModal } from "@/lib/modal";

const fmtDate = (d: string) => (d ? new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
const WHEN: Record<string, string> = { BeforeMarket: "avant l'ouverture", AfterMarket: "après la clôture", bmo: "avant l'ouverture", amc: "après la clôture" };

/** Ligne « Résultats » des chiffres clés : ouvre l'historique des publications (estimé / réel) et les trimestres à venir. */
export function EarningsDialog({ symbol, earnings, currency, children }: { symbol: string; earnings: Earning[]; currency: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [m, setM] = useState<"eps" | "rev">("eps");
  const next = earnings.find((e) => e.epsAct == null);
  const hasRev = earnings.some((e) => e.revAct != null || e.revEst != null);
  const show = earnings.slice(-8);
  const val = (e: Earning) => (m === "eps" ? [e.epsEst, e.epsAct] : [e.revEst, e.revAct]);
  const max = Math.max(...show.flatMap((e) => val(e).map((x) => Math.abs(x ?? 0))), 1e-9);
  const h = (x: number | null) => `${Math.max(2, (Math.abs(x ?? 0) / max) * 100)}%`;
  const lastRev = [...earnings].reverse().find((e) => e.revAct != null);
  const before = next?.revEst != null ? earnings.find((e) => e.period === next.period.replace(/\d{4}$/, (y) => String(Number(y) - 1))) : null;
  // Croissance dans la devise des comptes : l'effet du change est retiré.
  const yoyRev = before?.revAct ? (before.revAct / (before.fx ?? 1)) * (next?.fx ?? 1) : null;

  return (
    <>
      <button type="button" className="ks-btn" onClick={() => openModal(ref.current)}>{children}</button>
      <dialog ref={ref} className="modal ern" aria-labelledby="ern-title" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="modal-in">
          <div className="phd"><h2 id="ern-title">Résultats trimestriels · {symbol.replace(/\.US$/, "")}</h2><button type="button" className="x" onClick={() => ref.current?.close()} aria-label="Fermer">✕</button></div>
          {!earnings.length ? <p className="mute">Calendrier et estimations indisponibles pour cette valeur pour le moment.</p> : (<>
            <div className="ern-k">
              <div><span>Prochaine publication</span><b>{next ? fmtDate(next.date) : "—"}</b><small>{next ? (next.when && WHEN[next.when]) || next.period : "non communiquée"}</small></div>
              <div><span>BPA estimé</span><b>{next?.epsEst != null ? money(next.epsEst, currency) : "—"}</b><small>{next?.period ?? ""}</small></div>
              <div><span>CA estimé</span><b>{next?.revEst != null ? compact(next.revEst, currency) : lastRev ? compact(lastRev.revAct, currency) : "—"}</b><small>{next?.revEst != null ? (yoyRev ? `${pct(next.revEst / yoyRev - 1)} sur un an` : next.period) : lastRev ? `dernier publié (${lastRev.period})` : ""}</small></div>
            </div>
            {hasRev && (
              <nav className="fw-seg sm" aria-label="Indicateur">
                <button type="button" aria-pressed={m === "eps"} onClick={() => setM("eps")}>BPA</button>
                <button type="button" aria-pressed={m === "rev"} onClick={() => setM("rev")}>Chiffre d&apos;affaires</button>
              </nav>
            )}
            <div className="ern-lg"><span><i className="a" />Réel</span><span><i />Estimé</span><span><i className="f" />À venir</span></div>
            <div className="ern-bars" style={{ gridTemplateColumns: `repeat(${show.length},1fr)` }}>
              {show.map((e) => { const [est, act] = val(e); return (
                <div key={e.period} title={`${e.period} · estimé ${est ?? "—"} · réel ${act ?? "—"}`}>
                  {est != null && <i className={act == null ? "f" : ""} style={{ height: h(est) }} />}
                  {act != null && <i className={`a${act < 0 ? " neg" : ""}`} style={{ height: h(act) }} />}
                </div>
              ); })}
            </div>
            <div className="ern-bl" style={{ gridTemplateColumns: `repeat(${show.length},1fr)` }}>{show.map((e) => <span key={e.period}>{e.period}</span>)}</div>
            <div className="ern-tw">
              <table className="ern-t">
                <thead><tr><th>Trimestre</th><th>Publication</th><th>BPA estimé</th><th>BPA réel</th><th>Surprise</th>{hasRev && <><th>CA estimé</th><th>CA réel</th></>}</tr></thead>
                <tbody>
                  {[...earnings].reverse().map((e) => {
                    const s = e.epsAct != null && e.epsEst ? (e.epsAct - e.epsEst) / Math.abs(e.epsEst) : null;
                    return (
                      <tr key={e.period} className={e.epsAct == null ? "fut" : ""}>
                        <td>{e.period}</td><td>{fmtDate(e.date)}</td>
                        <td>{e.epsEst != null ? money(e.epsEst, currency) : "—"}</td>
                        <td>{e.epsAct != null ? money(e.epsAct, currency) : "—"}</td>
                        <td className={tone(s)}>{s == null ? "—" : pct(s)}</td>
                        {hasRev && <><td>{e.revEst != null ? compact(e.revEst, currency) : "—"}</td><td>{e.revAct != null ? compact(e.revAct, currency) : "—"}</td></>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="ern-note">{earnings.some((e) => e.epsEst != null) ? "Estimations : moyenne du consensus des analystes." : "Chiffres réels publiés. Les estimations des analystes et le calendrier arrivent avec la source de données EODHD."} Information, pas un conseil en investissement.</p>
          </>)}
        </div>
      </dialog>
    </>
  );
}
