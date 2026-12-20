"use client";
import Link from "next/link";
import { useState } from "react";
import { money, pct, tone } from "@/lib/format";
import { Logo } from "./Logo";
import { ResumeDialog } from "./ResumeDialog";

export type PosRow = { symbol: string; name: string; logo?: string; price: number; currency: string; weight: number; dayPct: number; dayEur: number; totPct: number | null; totEur: number };

/** Tableau « Mes positions » du tableau de bord : P&L du jour ou total, en % ou en € (clic sur la pastille). */
export function Positions({ rows, base, actions, more = true, rowExtra, limit }: { rows: PosRow[]; base: string; actions?: React.ReactNode; more?: boolean; rowExtra?: Record<string, React.ReactNode>; limit?: number }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const [period, setPeriod] = useState<"day" | "all">("all");
  const [unit, setUnit] = useState<"pct" | "eur">("pct");
  const flip = () => setUnit(unit === "pct" ? "eur" : "pct");
  return (
    <section className="mp-card" aria-label="Mes positions">
      <div className="mp-hd"><h2>Mes positions</h2><span className="mp-act">{rows.length > 0 && <ResumeDialog rows={rows} base={base} />}{actions}{more && <Link href="/portefeuilles">Tout voir →</Link>}</span></div>
      {rows.length ? (<>
        <div className="mp-seg" role="tablist" aria-label="P&L">
          <button type="button" role="tab" aria-selected={period === "day"} onClick={() => setPeriod("day")}>Jour</button>
          <button type="button" role="tab" aria-selected={period === "all"} onClick={() => setPeriod("all")}>Total</button>
        </div>
        <table className="mp-t">
          <thead><tr><th>Action</th><th>Cours</th><th className="mp-w">Poids</th><th>P&amp;L {period === "day" ? "jour" : "total"}</th>{rowExtra && <th></th>}</tr></thead>
          <tbody>
            {shown.map((r) => {
              const v = period === "day" ? (unit === "eur" ? r.dayEur : r.dayPct) : unit === "eur" ? r.totEur : r.totPct;
              return (
                <tr key={r.symbol}>
                  <td><Link href={`/actions/${encodeURIComponent(r.symbol)}`} className="mp-as"><Logo symbol={r.symbol} name={r.name} src={r.logo} size={30} /><span><b>{r.symbol.split(".")[0]}</b><small>{r.name}</small></span></Link></td>
                  <td>{money(r.price, r.currency)}</td>
                  <td className="mp-w"><span className="mp-wv">{pct(r.weight, 0, false)}<i><b style={{ width: `${Math.round(r.weight * 100)}%` }} /></i></span></td>
                  <td><button type="button" className={`mp-pl ${tone(v)}`} onClick={flip} title="Afficher en € ou en %">{unit === "eur" ? `${(v ?? 0) >= 0 ? "+" : "−"}${money(Math.abs(v ?? 0), base, 0)}` : pct(v, period === "day" ? 2 : 0)}</button></td>
                  {rowExtra && <td className="mp-x">{rowExtra[r.symbol]}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </>) : <p className="mute">Vos positions apparaîtront ici dès votre première action ajoutée.</p>}
    </section>
  );
}
