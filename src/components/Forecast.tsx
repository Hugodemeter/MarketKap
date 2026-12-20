import type { Bar } from "@/lib/market/types";
import type { FhForecast, FhTrend } from "@/lib/market/finnhub";
import { money, pct } from "@/lib/format";

/**
 * Onglet « Forecast » sur le modèle de Stock Analysis, au style MarketKap.
 * Tous les chiffres viennent tels quels de la source (Finnhub) : rien n'est estimé ni inventé ici.
 * Seul le libellé du consensus est déduit de la répartition publiée (échelle 1 = achat fort … 5 = vente forte).
 */
type Target = { mean: number | null; median: number | null; low: number | null; high: number | null; analysts?: number | null; source: string; updated?: string | null };
type Props = { name: string; symbol: string; price: number; currency: string; bars: Bar[]; fc: FhForecast | null; target: Target | null };

const LABELS = ["Achat fort", "Achat", "Conserver", "Vente", "Vente forte"] as const;
const total = (t: FhTrend) => t.strongBuy + t.buy + t.hold + t.sell + t.strongSell;
const score = (t: FhTrend) => (t.strongBuy + 2 * t.buy + 3 * t.hold + 4 * t.sell + 5 * t.strongSell) / total(t);
const label = (s: number) => LABELS[Math.min(4, Math.max(0, Math.round(s) - 1))];
const month = (p: string, long = false) => new Date(p + (p.length === 7 ? "-01" : "") + "T12:00:00Z").toLocaleDateString("fr-FR", { month: long ? "long" : "short", year: "numeric" });

export function Forecast({ name, symbol, price, currency, bars, fc, target }: Props) {
  const us = symbol.endsWith(".US");
  const last = fc?.trends[0] ?? null;
  const n = last ? total(last) : 0;
  const s = last ? score(last) : null;
  const up = (v: number | null) => (v == null || !price ? null : (v / price - 1));
  const mean = target?.mean ?? null;

  return (
    <div className="finwhite fc">
      <div className="fw-top">
        <div>
          <h2>Forecast {name}</h2>
          <p>Prévisions et recommandations des analystes · source Finnhub{last ? `, ${month(last.period, true)}` : ""}</p>
        </div>
      </div>

      {!fc && !target ? (
        <p className="fw-empty">{us
          ? "Prévisions des analystes momentanément indisponibles pour cette valeur."
          : "Les prévisions d'analystes ne sont disponibles gratuitement que pour les actions américaines. Pour les valeurs européennes et asiatiques, il faut une source payante."}</p>
      ) : (<>
        <div className="fc-top">
          <div className="rw-card fc-cons">
            <h3>Consensus des analystes</h3>
            {last && s != null ? (<>
              <p className="fc-txt">
                Selon {n} analystes suivis par Finnhub, {name} a un consensus « {label(s)} »
                {mean != null ? <> et un objectif de cours moyen de {money(mean, currency)}, soit {fmtUp(up(mean))} par rapport au cours actuel</> : null}.
                {target?.low != null && target.high != null ? <> L&apos;objectif le plus bas est {money(target.low, currency)} ({fmtUp(up(target.low))}), le plus haut {money(target.high, currency)} ({fmtUp(up(target.high))}).</> : null}
              </p>
              <Gauge s={s} />
              <div className="fc-verdict">Consensus : <b>{label(s)}</b></div>
              <Breakdown t={last} />
            </>) : <p className="fw-empty">Aucune recommandation publiée.</p>}
          </div>

          <div className="rw-card fc-pt">
            <h3>Objectif de cours</h3>
            <TargetChart bars={bars} price={price} currency={currency} target={target} />
            {target && mean != null ? (
              <table className="fc-tbl">
                <thead><tr><th>Objectif</th><th>Bas</th><th>Moyen</th><th>Médian</th><th>Haut</th></tr></thead>
                <tbody>
                  <tr><td>Cours</td>{[target.low, mean, target.median, target.high].map((v, i) => <td key={i}>{v == null ? "—" : money(v, currency)}</td>)}</tr>
                  <tr><td>Écart</td>{[target.low, mean, target.median, target.high].map((v, i) => { const u = up(v); return <td key={i} className={u == null ? "" : u >= 0 ? "up" : "dn"}>{fmtUp(u)}</td>; })}</tr>
                </tbody>
              </table>
            ) : (
              <p className="fc-note">Les objectifs de cours des analystes (bas, moyen, médian, haut) ne sont publiés par aucune source gratuite. Ils s&apos;afficheront ici dès qu&apos;une source de données payante sera branchée.</p>
            )}
          </div>
        </div>

        {fc && fc.trends.length > 0 && <Trends trends={fc.trends.slice(0, 6).reverse()} />}
        {fc && fc.surprises.length > 0 && <Surprises rows={fc.surprises} currency={currency} />}
        <p className="fc-src">Recommandations et résultats repris tels quels de Finnhub. Ces avis d&apos;analystes sont une information, pas un conseil d&apos;investissement.</p>
      </>)}
    </div>
  );
}

const fmtUp = (u: number | null) => (u == null ? "—" : pct(u, 2));

function Gauge({ s }: { s: number }) {
  // 1 (achat fort) à droite, 5 (vente forte) à gauche.
  const R = 90, cx = 110, cy = 104, w = 22;
  const pt = (a: number, r: number) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  const seg = (i: number) => {
    const a0 = Math.PI - (i * Math.PI) / 5, a1 = Math.PI - ((i + 1) * Math.PI) / 5;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, R - w), [x3, y3] = pt(a0, R - w);
    return `M${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1} L${x2},${y2} A${R - w},${R - w} 0 0 0 ${x3},${y3} Z`;
  };
  const t = (5 - s) / 4, a = Math.PI - t * Math.PI;
  const [nx, ny] = pt(a, R - 30);
  const active = 4 - Math.min(4, Math.max(0, Math.round(s) - 1));
  return (
    <svg className="fc-gauge" viewBox="0 0 220 120" role="img" aria-label={`Consensus ${label(s)}`}>
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={seg(i)} fill={i === active ? "#16181d" : ["#ececec", "#e0e0e0", "#d2d2d2", "#c2c2c2", "#b0b0b0"][i]} stroke="#fff" strokeWidth="2" />)}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#16181d" strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="6" fill="#16181d" />
      <text x="12" y="118" fontSize="10" fill="#808080">Vente</text>
      <text x="208" y="118" fontSize="10" fill="#808080" textAnchor="end">Achat</text>
    </svg>
  );
}

function Breakdown({ t }: { t: FhTrend }) {
  const vals = [t.strongBuy, t.buy, t.hold, t.sell, t.strongSell], n = total(t);
  return (
    <div className="fc-bd">
      {vals.map((v, i) => (
        <div key={i} className="fc-bdr">
          <span>{LABELS[i]}</span>
          <i><b style={{ width: `${(v / n) * 100}%` }} /></i>
          <em>{v}</em>
        </div>
      ))}
    </div>
  );
}

function TargetChart({ bars, price, currency, target }: { bars: Bar[]; price: number; currency: string; target: Target | null }) {
  // Cours de fin de mois sur 12 mois, puis le cours actuel.
  const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const byMonth = new Map<string, number>();
  for (const b of bars) if (b.time >= since) byMonth.set(b.time.slice(0, 7), b.close);
  const pts = [...byMonth.entries()].map(([m, c]) => ({ m, c }));
  if (pts.length && isFinite(price)) pts[pts.length - 1] = { m: pts[pts.length - 1].m, c: price };
  if (pts.length < 2) return <p className="fw-empty">Historique de cours indisponible.</p>;
  const tg = target && target.mean != null ? target : null;
  const ys = [...pts.map((p) => p.c), ...(tg ? [tg.low, tg.mean, tg.high].filter((v): v is number => v != null) : [])];
  const lo = Math.min(...ys) * 0.94, hi = Math.max(...ys) * 1.06;
  const W = 640, H = 240, L = 52, Rr = tg ? 92 : 16, T = 22, B = 26;
  const mid = tg ? L + (W - L - Rr) / 2 : W - Rr;
  const x = (i: number) => L + (i / (pts.length - 1)) * (mid - L);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const end = W - Rr;
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const fmt = (v: number) => money(v, currency, 0);
  const lx = x(pts.length - 1), ly = y(pts[pts.length - 1].c);
  const tag = (v: number | null, l: string, c: string) => v == null ? null : (
    <g key={l}>
      <line x1={lx} y1={ly} x2={end} y2={y(v)} stroke={c} strokeWidth="1.25" strokeDasharray="5 4" />
      <text x={end + 8} y={y(v) - 3} fontSize="10" fill="#808080">{l}</text>
      <text x={end + 8} y={y(v) + 10} fontSize="11" fill={c}>{money(v, currency)}</text>
    </g>
  );
  return (
    <svg className="fc-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cours sur 12 mois et objectifs des analystes">
      {ticks.map((v, i) => <g key={i}><line x1={L} x2={end} y1={y(v)} y2={y(v)} stroke="#f0f1f3" /><text x={L - 8} y={y(v) + 4} fontSize="10" fill="#9a9a9a" textAnchor="end">{fmt(v)}</text></g>)}
      {tg && <><line x1={mid} x2={mid} y1={T - 10} y2={H - B} stroke="#e3e5e8" /><text x={mid - 8} y={T - 6} fontSize="10" fill="#808080" textAnchor="end">12 derniers mois</text><text x={mid + 8} y={T - 6} fontSize="10" fill="#808080">Prévision à 12 mois</text></>}
      <polyline fill="none" stroke="#16181d" strokeWidth="1.25" points={pts.map((p, i) => `${x(i)},${y(p.c)}`).join(" ")} />
      {tg && [tag(tg.high, "Haut", "#2f8a2c"), tag(tg.mean, "Moyen", "#16181d"), tag(tg.low, "Bas", "#d23f3f")]}
      <circle cx={lx} cy={ly} r="3" fill="#16181d" />
      <text x={L} y={H - 6} fontSize="10" fill="#9a9a9a">{month(pts[0].m)}</text>
      <text x={mid} y={H - 6} fontSize="10" fill="#9a9a9a" textAnchor={tg ? "middle" : "end"}>{month(pts[pts.length - 1].m)}</text>
      {tg && <text x={end} y={H - 6} fontSize="10" fill="#9a9a9a" textAnchor="end">{month(new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 7))}</text>}
    </svg>
  );
}

function Trends({ trends }: { trends: FhTrend[] }) {
  const max = Math.max(...trends.map(total));
  const shades = ["#16181d", "#5a5d63", "#a6a9ae", "#d8dadd", "#eceef1"];
  return (
    <div className="rw-card fc-sec">
      <h3>Évolution des recommandations</h3>
      <div className="fc-tr">
        {trends.map((t) => {
          const v = [t.strongBuy, t.buy, t.hold, t.sell, t.strongSell];
          return (
            <div key={t.period} className="fc-trc">
              <div className="fc-trb" style={{ height: `${(total(t) / max) * 100}%` }} title={v.map((x, i) => `${LABELS[i]} ${x}`).join(" · ")}>
                {v.map((x, i) => x > 0 && <span key={i} style={{ flexGrow: x, background: shades[i] }}>{x}</span>)}
              </div>
              <small>{month(t.period)}</small>
            </div>
          );
        })}
      </div>
      <div className="fc-leg">{LABELS.map((l, i) => <span key={l}><i style={{ background: shades[i] }} />{l}</span>)}</div>
    </div>
  );
}

function Surprises({ rows, currency }: { rows: FhForecast["surprises"]; currency: string }) {
  return (
    <div className="rw-card fc-sec">
      <h3>Bénéfice par action : estimations et résultats publiés</h3>
      <div className="fc-scroll">
        <table className="fc-tbl">
          <thead><tr><th>Trimestre</th><th>Estimation</th><th>Publié</th><th>Surprise</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.period}>
                <td>T{r.quarter} {r.year}</td>
                <td>{r.estimate == null ? "—" : money(r.estimate, currency)}</td>
                <td>{r.actual == null ? "—" : money(r.actual, currency)}</td>
                <td className={r.surprisePercent == null ? "" : r.surprisePercent >= 0 ? "up" : "dn"}>{r.surprisePercent == null ? "—" : pct(r.surprisePercent / 100, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
