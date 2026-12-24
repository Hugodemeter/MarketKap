"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { money, pct } from "@/lib/format";
import { isText, parseSort, sortValue, type SortCol } from "@/lib/company-sort";
import type { CompanyRow } from "@/lib/companies";
import { Logo } from "./Logo";

const ok = (v?: number | null): v is number => v != null && Number.isFinite(v);
function Pct({ v }: { v?: number | null }) {
  if (!ok(v)) return <span className="mute">—</span>;
  return <span className={`dx-pc ${v < 0 ? "dn" : "up"}`}>{pct(v, 2)}</span>;
}

/** Titre à remettre au focus après un tri au clavier : le tableau est remonté avec ses nouvelles lignes. */
let refocus: SortCol | null = null;

/** Titre de colonne cliquable : un clic trie, un deuxième inverse. */
function Head({ col, label, sort, right, wide, onSort }: { col: SortCol; label: string; sort: ReturnType<typeof parseSort>; right?: boolean; wide?: boolean; onSort: (c: SortCol) => void }) {
  const on = sort?.col === col, up = on && isText(col) !== sort.reverse;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (refocus === col) ref.current?.focus({ preventScroll: true }); }, [col]);
  return (
    <th scope="col" className={[right && "dx-r", wide && "dx-w"].filter(Boolean).join(" ") || undefined} aria-sort={on ? (up ? "ascending" : "descending") : undefined}>
      <button ref={ref} type="button" className={`dx-th${on ? " on" : ""}`} onClick={(e) => { refocus = e.detail === 0 ? col : null; onSort(col); }}>
        <span>{label}</span>
        <svg viewBox="0 0 8 12" width="8" height="12" aria-hidden="true"><path className={on && up ? "a" : undefined} d="M4 1 7 4.6H1z" /><path className={on && !up ? "a" : undefined} d="M4 11 1 7.4h6z" /></svg>
      </button>
    </th>
  );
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
  const router = useRouter(), path = usePathname();
  const [sorting, start] = useTransition();
  const sort = parseSort(new URLSearchParams(query).get("tri") ?? undefined, perf);
  const onSort = (col: SortCol) => {
    const p = new URLSearchParams(query);
    p.set("tri", sortValue({ col, reverse: sort?.col === col && !sort.reverse }));
    start(() => router.push(`${path}?${p}`, { scroll: false }));
  };
  useEffect(() => { if (!loading) refocus = null; }, [loading]);
  // Téléphone : deux colonnes de performance seulement, dont celle du tri en cours.
  const second = sort && !isText(sort.col) && sort.col !== "an" ? sort.col : "mois";
  const wide = (c: SortCol) => perf && c !== "an" && c !== second;
  const w = (c: SortCol) => `dx-r${wide(c) ? " dx-w" : ""}`;
  const head = (col: SortCol, label: string, right = true) => <Head col={col} label={label} sort={sort} right={right} wide={right && wide(col)} onSort={onSort} />;
  const list = [...rows, ...more];
  const dash = loading ? <span className="dx-sk" aria-hidden="true" /> : null;
  return (
    <>
      <div className="dx-tbw">
        <table className={`dx-tb${perf ? " perf" : ""}`} aria-busy={loading || sorting || state === "wait"}>
          <thead><tr>
            {head("nom", "Entreprise", false)}
            {!perf && <>{head("secteur", "Secteur", false)}{head("activite", "Activité", false)}{head("pays", "Pays", false)}</>}
            {head("cours", "Cours")}{head("jour", "Aujourd'hui")}
            {perf && <>{head("semaine", "1 semaine")}{head("mois", "1 mois")}{head("janvier", "Depuis janvier")}{head("an", "1 an")}</>}
          </tr></thead>
          <tbody>
            {loading && !list.length && Array.from({ length: Math.min(size, total) }, (_, i) => (
              <tr key={i}>
                <th scope="row"><span className="dx-ph"><i /><span className="dx-sk" /></span></th>
                {!perf && <><td className="dx-m">{dash}</td><td className="dx-m">{dash}</td><td className="dx-m">{dash}</td></>}
                <td className={`${w("cours")} dx-p`}>{dash}</td><td className={`${w("jour")} dx-d`}>{dash}</td>
                {perf && (["semaine", "mois", "janvier", "an"] as const).map((c) => <td key={c} className={w(c)}>{dash}</td>)}
              </tr>
            ))}
            {list.map((c) => {
              const code = c.symbol.slice(0, c.symbol.lastIndexOf("."));
              return (
                <tr key={c.symbol}>
                  <th scope="row"><Link href={`/actions/${encodeURIComponent(c.symbol)}`} prefetch={false}>
                    <span className="dx-lg"><Logo symbol={c.symbol} name={c.name} src={c.logo} size={34} /></span>
                    <span className="dx-n"><b>{c.name}</b><small>{code}<span className="dx-mb"> · {c.activity}</span></small></span>
                  </Link></th>
                  {!perf && <><td className="dx-m">{c.sector}</td><td className="dx-m">{c.activity}</td><td className="dx-m">{c.country}</td></>}
                  <td className={`${w("cours")} dx-p`}>{dash ?? money(c.price, c.currency)}</td>
                  <td className={`${w("jour")} dx-d`}>{dash ?? <Pct v={c.changePct} />}</td>
                  {perf && <><td className={w("semaine")}>{dash ?? <Pct v={c.w1} />}</td><td className={w("mois")}>{dash ?? <Pct v={c.m1} />}</td><td className={w("janvier")}>{dash ?? <Pct v={c.ytd} />}</td><td className={w("an")}>{dash ?? <Pct v={c.y1} />}</td></>}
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
