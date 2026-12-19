"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { money, num, pct, tone } from "@/lib/format";
import { Logo } from "./Logo";

export type HoldingRow = {
  symbol: string; name: string; logo?: string; quantity: number; value: number;
  dayEur: number; dayPct: number; totEur: number; totPct: number | null;
};

const SORTS = [["value", "Valeur"], ["pnl", "P&L"], ["name", "Nom"]] as const;
type SortKey = (typeof SORTS)[number][0];

/** Liste des actifs : P&L du jour ou total, en € ou en % (un tap sur un chiffre bascule toute la liste). */
export function Holdings({ rows, currency, total, add, limit }: {
  rows: HoldingRow[]; currency: string; limit?: number;
  total: { dayEur: number; dayPct: number | null; totEur: number; totPct: number | null; realized: number };
  add?: React.ReactNode;
}) {
  const [period, setPeriod] = useState<"day" | "all">("day");
  const [unit, setUnit] = useState<"pct" | "eur">("pct");
  const [sort, setSort] = useState<SortKey>("value");
  const [desc, setDesc] = useState(true);
  const [all, setAll] = useState(false);

  const pnl = (r: { dayEur: number; dayPct: number | null; totEur: number; totPct: number | null }) =>
    period === "day" ? { eur: r.dayEur, pct: r.dayPct } : { eur: r.totEur, pct: r.totPct };

  const sorted = useMemo(() => {
    const k = (r: HoldingRow) => (sort === "value" ? r.value : sort === "pnl" ? (unit === "eur" ? pnl(r).eur : pnl(r).pct ?? 0) : 0);
    const out = [...rows].sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name, "fr") : k(a) - k(b)));
    return desc ? out.reverse() : out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort, desc, period, unit]);

  const show = (v: { eur: number; pct: number | null }) => {
    const txt = unit === "eur" ? `${v.eur >= 0 ? "+" : "−"}${money(Math.abs(v.eur), currency)}` : pct(v.pct == null ? null : Math.abs(v.pct), 2, false);
    return <><i aria-hidden="true">{(unit === "eur" ? v.eur : v.pct ?? 0) >= 0 ? "▲" : "▼"}</i>{txt}</>;
  };
  const flip = (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); setUnit((u) => (u === "pct" ? "eur" : "pct")); };
  const tot = pnl(total);

  return (
    <section className="hold" aria-label="Mes actions">
      <div className="hold-hd"><h2>Mes actions</h2>
        <span className="hold-seg" role="tablist" aria-label="P&L">
          <button type="button" role="tab" aria-selected={period === "day"} onClick={() => setPeriod("day")}>Jour</button>
          <button type="button" role="tab" aria-selected={period === "all"} onClick={() => setPeriod("all")}>Total</button>
        </span>
      </div>
      <div className="hold-bar">
        <label className="hold-sort" aria-label="Trier par">
          <select value={sort} onChange={(e) => { const k = e.target.value as SortKey; setSort(k); setDesc(k !== "name"); }}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <button type="button" className="hold-dir" onClick={() => setDesc((d) => !d)} aria-label={desc ? "Ordre décroissant" : "Ordre croissant"} title="Inverser l'ordre">⇅</button>
        <span style={{ marginLeft: "auto" }}>{add}</span>
      </div>
      {rows.length ? (
        <>
          <ul>
            {(limit && !all ? sorted.slice(0, limit) : sorted).map((r) => {
              const v = pnl(r);
              return (
                <li key={r.symbol}>
                  <Link href={`/actions/${encodeURIComponent(r.symbol)}`}>
                    <Logo symbol={r.symbol} name={r.name} src={r.logo} />
                    <span className="h-n"><b>{r.name}</b><small>{num(r.quantity, r.quantity % 1 ? 2 : 0)} action{r.quantity > 1 ? "s" : ""}</small></span>
                    <span className="h-v"><b>{money(r.value, currency)}</b>
                      <button type="button" className={`h-pl ${tone(unit === "eur" ? v.eur : v.pct)}`} onClick={flip} title="Afficher en € ou en %">{show(v)}</button>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {limit && rows.length > limit && <button type="button" className="hold-more" onClick={() => setAll((a) => !a)}>{all ? "Réduire" : `Voir les ${rows.length} lignes`} →</button>}
          <div className="hold-tot">
            <span>{period === "day" ? "P&L du jour" : "P&L total"}{period === "all" && total.realized ? <small> dont {money(total.realized, currency)} réalisés</small> : null}</span>
            <button type="button" className={`h-pl big ${tone(unit === "eur" ? tot.eur : tot.pct)}`} onClick={flip} title="Afficher en € ou en %">{show(tot)}</button>
          </div>
        </>
      ) : <p className="mute">Aucune action pour l&apos;instant. Ajoutez votre premier achat avec le bouton « Ajouter ».</p>}
    </section>
  );
}
