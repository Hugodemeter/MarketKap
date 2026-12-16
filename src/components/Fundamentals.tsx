import { cagr, type Metric } from "@/lib/analysis";
import { compact, money, num, pct, tone } from "@/lib/format";

/** Grille d'histogrammes annuels, rendue côté serveur (barres en CSS). */
export function Fundamentals({ metrics, years, currency }: { metrics: Metric[]; years: number[]; currency: string }) {
  const show = (m: Metric, v: number | null) =>
    v == null ? "—" : m.unit === "pct" ? pct(v, 1, false) : m.unit === "perShare" ? money(v, currency) : m.unit === "count" ? compact(v) : compact(v, currency);
  return (
    <>
      <div className="cards">
        {metrics.map((m) => {
          const vals = m.values.map((v) => v ?? 0);
          const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), rg = hi - lo || 1, z = (-lo / rg) * 100;
          const span = Math.min(10, vals.length - 1);
          const g = m.growth ? cagr(vals, span) : null;
          const known = m.values.filter((v): v is number => v != null);
          const mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
          return (
            <div className="panel card" key={m.key}>
              <div className="hd"><h3>{m.label}</h3></div>
              <div className="hd">
                <b>{show(m, m.values.at(-1) ?? null)}</b>
                {m.growth ? (
                  <span className={`sm ${tone(g)}`}>{g == null ? "—" : `${pct(g)} /an sur ${span} ans`}</span>
                ) : (
                  <span className="sm mute">moy. {show(m, mean)}</span>
                )}
              </div>
              <div className="bars" role="img" aria-label={`${m.label} par exercice`}>
                <span className="z" style={{ bottom: `${z}%` }} />
                {vals.map((v, i) => (
                  <div key={years[i]} title={`${years[i]} : ${show(m, m.values[i])}`}>
                    <i style={{ bottom: `${v >= 0 ? z : z - (-v / rg) * 100}%`, height: `${(Math.abs(v) / rg) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="yrs"><span>{years[0]}</span><span>{years.at(-1)}</span></div>
            </div>
          );
        })}
      </div>
      <p className="note">Exercices annuels publiés {years[0]}–{years.at(-1)}, en {currency}. Survolez une barre pour lire la valeur de l&apos;année. {num(years.length, 0)} exercices disponibles.</p>
    </>
  );
}
