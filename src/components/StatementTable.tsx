import type { StatementLine } from "@/lib/market/types";
import type { RatioTable } from "@/lib/analysis";
import { compact, num, pct } from "@/lib/format";

/** Montant en millions (sans unité), BPA à 2 décimales, nombre d'actions en millions. */
function cell(v: number | null, kind: StatementLine["kind"]) {
  if (v == null || !Number.isFinite(v)) return "—";
  if (kind === "ps") return num(v, 2);
  const m = v / 1e6;
  return num(m, Math.abs(m) >= 100 ? 0 : Math.abs(m) >= 1 ? 1 : 2);
}

/** État financier complet : une ligne par poste, une colonne par période, la plus récente à droite. */
export function StatementTable({ title, labels, lines }: { title: string; labels: string[]; lines: StatementLine[] }) {
  if (!lines.length) return <div className="st-card"><h3>{title}</h3><p className="fw-empty">Non publié par la source de données pour cette valeur.</p></div>;
  return (
    <div className="st-card">
      <h3>{title}</h3>
      <div className="st-wrap">
        <table className="st-t">
          <thead><tr><th>{""}</th>{labels.map((l) => <th key={l}>{l}</th>)}</tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.key} className={l.strong ? "strong" : ""}>
                <th scope="row">{l.label}{l.kind === "shares" ? " (M)" : l.kind === "ps" ? "" : ""}</th>
                {l.values.map((v, i) => <td key={i} className={v != null && v < 0 ? "neg" : ""}>{cell(v, l.kind)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Ratios historiques par exercice. */
export function RatioHistory({ tables, labels, currency }: { tables: RatioTable[]; labels: string[]; currency: string }) {
  const f = (v: number | null, k: RatioTable["rows"][number]["kind"]) =>
    v == null || !Number.isFinite(v) ? "—" : k === "pct" ? pct(v, 1, false) : k === "days" ? `${num(v, 0)} j` : k === "money" ? (Math.abs(v) >= 1e5 ? compact(v, currency) : num(v, 2)) : `${num(v, 1)}x`;
  return (
    <>
      {tables.map((t) => (
        <div key={t.title} className="st-card">
          <h3>{t.title}</h3>
          <div className="st-wrap">
            <table className="st-t">
              <thead><tr><th>{""}</th>{labels.map((l) => <th key={l}>{l}</th>)}</tr></thead>
              <tbody>{t.rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th>{r.values.map((v, i) => <td key={i}>{f(v, r.kind)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      ))}
    </>
  );
}
