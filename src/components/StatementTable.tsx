import type { StatementLine } from "@/lib/market/types";
import type { StatementView, ViewRow } from "@/lib/market/view";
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

/** Format Stock Analysis : millions à 2 décimales sous 1 000, sans décimale au-delà. */
function vcell(v: number | null, kind: ViewRow["kind"]) {
  if (v == null || !Number.isFinite(v)) return "—";
  if (kind === "pct") return `${v > 0 ? "" : ""}${num(v * 100, 2)} %`;
  if (kind === "ps") return num(v, 2);
  const m = v / 1e6;
  return num(m, Math.abs(m) >= 1000 ? 0 : 2);
}
const endFr = (e?: string) => (e ? new Date(e + "T12:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "");

/** État financier façon Stock Analysis : TTM en tête, puis du plus récent au plus ancien, croissances et marges. */
export function StatementViewTable({ title, view }: { title: string; view: StatementView }) {
  const T = ({ rows, h }: { rows: ViewRow[]; h: string }) => (
    <div className="st-card">
      <h3>{h}</h3>
      <div className="st-wrap">
        <table className="st-t st-sa">
          <thead>
            <tr><th>Période</th>{view.cols.map((c, i) => <th key={i}>{c.label}</th>)}</tr>
            <tr className="st-end"><th>Clôture</th>{view.cols.map((c, i) => <th key={i}>{endFr(c.end)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className={[r.strong ? "strong" : "", r.sub ? "sub" : ""].join(" ").trim() || undefined}>
                <th scope="row">{r.label}{r.kind === "shares" ? " (M)" : ""}</th>
                {r.values.map((v, i) => <td key={i} className={r.tone && v != null ? (v > 0 ? "pos" : v < 0 ? "neg" : "") : v != null && v < 0 && r.kind !== "pct" ? "neg" : ""}>{vcell(v, r.kind)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
  if (!view.main.length) return <div className="st-card"><h3>{title}</h3><p className="fw-empty">Non publié par la source de données pour cette valeur.</p></div>;
  return (
    <>
      <T rows={view.main} h={title} />
      {view.extra.length > 0 && <T rows={view.extra} h="Indicateurs complémentaires" />}
    </>
  );
}
