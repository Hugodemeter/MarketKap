"use client";
import Link from "next/link";
import { useState } from "react";
import { money, pct } from "@/lib/format";
import type { CompanyRow } from "@/lib/companies";
import { Logo } from "./Logo";

const ok = (v?: number | null): v is number => v != null && Number.isFinite(v);
function Pct({ v }: { v?: number | null }) {
  if (!ok(v)) return <span className="mute">—</span>;
  return <span className={`dx-pc ${v < 0 ? "dn" : "up"}`}>{pct(v, 2)}</span>;
}

/** Tableau des entreprises. Sans cours (`loading`), les lignes s'affichent tout de suite et les prix arrivent ensuite. */
export function CompanyTable({ rows, total, size, query, perf, loading }: { rows: CompanyRow[]; total: number; size: number; query: string; perf: boolean; loading?: boolean }) {
  const [more, setMore] = useState<CompanyRow[]>([]);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<"idle" | "wait" | "error">("idle");
  const load = async () => {
    setState("wait");
    try {
      const r = await fetch(`/api/entreprises?${query}${query ? "&" : ""}page=${page}`);
      if (!r.ok) throw new Error();
      const next: CompanyRow[] = await r.json();
      setMore((m) => [...m, ...next]);
      setPage((p) => p + 1);
      setState("idle");
    } catch { setState("error"); }
  };
  const list = [...rows, ...more];
  const dash = loading ? <span className="dx-sk" aria-hidden="true" /> : null;
  return (
    <>
      <div className="dx-tbw">
        <table className={`dx-tb${perf ? " perf" : ""}`} aria-busy={loading || state === "wait"}>
          <thead><tr>
            <th scope="col">Entreprise</th>
            {perf ? <><th scope="col" className="dx-r dx-w">Cours</th><th scope="col" className="dx-r dx-w">Aujourd&apos;hui</th><th scope="col" className="dx-r dx-w">1 semaine</th><th scope="col" className="dx-r">1 mois</th><th scope="col" className="dx-r dx-w">Depuis janvier</th><th scope="col" className="dx-r">1 an</th></>
              : <><th scope="col">Secteur</th><th scope="col">Activité</th><th scope="col">Pays</th><th scope="col" className="dx-r">Cours</th><th scope="col" className="dx-r">Aujourd&apos;hui</th></>}
          </tr></thead>
          <tbody>
            {list.map((c) => {
              const code = c.symbol.slice(0, c.symbol.lastIndexOf("."));
              return (
                <tr key={c.symbol}>
                  <th scope="row"><Link href={`/actions/${encodeURIComponent(c.symbol)}`} prefetch={false}>
                    <span className="dx-lg"><Logo symbol={c.symbol} name={c.name} src={c.logo} size={34} /></span>
                    <span className="dx-n"><b>{c.name}</b><small>{code}<span className="dx-mb"> · {c.activity}</span></small></span>
                  </Link></th>
                  {!perf && <><td className="dx-m">{c.sector}</td><td className="dx-m">{c.activity}</td><td className="dx-m">{c.country}</td></>}
                  <td className={`dx-r dx-p${perf ? " dx-w" : ""}`}>{dash ?? money(c.price, c.currency)}</td>
                  <td className={`dx-r dx-d${perf ? " dx-w" : ""}`}>{dash ?? <Pct v={c.changePct} />}</td>
                  {perf && <><td className="dx-r dx-w">{dash ?? <Pct v={c.w1} />}</td><td className="dx-r">{dash ?? <Pct v={c.m1} />}</td><td className="dx-r dx-w">{dash ?? <Pct v={c.ytd} />}</td><td className="dx-r">{dash ?? <Pct v={c.y1} />}</td></>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!loading && page * size < total && (
        <div className="dx-more">
          <button type="button" onClick={load} disabled={state === "wait"}>{state === "wait" ? "Chargement…" : "Afficher la suite"}</button>
          {state === "error" && <p className="mute sm" role="alert">La suite n&apos;a pas pu se charger. Réessaie.</p>}
        </div>
      )}
    </>
  );
}
