import type { AnnualFinancials, Bar, Earning, Quote, Statements } from "./types";
import { convertStatements } from "./statements";
import type { StatementView } from "./view";

/**
 * Tout ce qui décrit une entreprise s'affiche en dollars américains (Hugo, 22/12) ; le portefeuille du client reste en euros.
 *
 * Taux retenus :
 * - cours, capitalisation et objectifs d'aujourd'hui : taux du jour ;
 * - cours passés : taux du même jour ;
 * - comptes de résultat et flux de trésorerie : taux moyen de la période ;
 * - bilan : taux à la date de clôture.
 * Ratios, marges et croissances se calculent dans la devise d'origine, avant conversion : le change ne les déforme pas.
 * Taux introuvable : le montant garde sa devise d'origine (et son symbole) plutôt qu'une conversion fausse.
 */
export const COMPANY_CURRENCY = "USD";

/** Valeur en dollars d'une unité de `from`. `days` : un taux par séance, du plus ancien au plus récent (vide pour le dollar). */
export type UsdRates = { from: string; now: number; days: { time: string; rate: number }[] };

export const USD_RATES: UsdRates = { from: COMPANY_CURRENCY, now: 1, days: [] };

/** Construit la série de taux. `inverse` : la source donne le nombre d'unités pour un dollar (USDJPY). */
export function ratesFrom(from: string, bars: Bar[], inverse: boolean): UsdRates | null {
  const raw = bars.filter((b) => b.close > 0).map((b) => ({ time: b.time, rate: inverse ? 1 / b.close : b.close }));
  // Point aberrant isolé (erreur de la source) : loin de ses deux voisins alors que ceux-ci sont proches entre eux.
  const far = (a: number, b: number) => Math.abs(a / b - 1) > 0.08;
  const days = raw.filter((x, i) => !raw[i - 1] || !raw[i + 1] || !(far(x.rate, raw[i - 1].rate) && far(x.rate, raw[i + 1].rate) && !far(raw[i - 1].rate, raw[i + 1].rate)));
  return days.length ? { from, now: days[days.length - 1].rate, days } : null;
}

/** Nombre de séances de la série à la date `d` ou avant. */
function upTo(r: UsdRates, d: string) {
  let lo = 0, hi = r.days.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (r.days[m].time <= d) lo = m + 1; else hi = m; }
  return lo;
}
/** Taux du jour `d` (ou de la séance précédente) ; null avant le début de la série. */
export function rateAt(r: UsdRates, d: string): number | null {
  if (r.from === COMPANY_CURRENCY) return 1;
  const n = upTo(r, d);
  return n ? r.days[n - 1].rate : null;
}
/** Taux moyen des `months` mois terminés le `end`. */
export function rateAvg(r: UsdRates, end: string, months: number): number | null {
  if (r.from === COMPANY_CURRENCY) return 1;
  const s = new Date(end + "T00:00:00Z");
  // Dernier jour du mois de départ : douze mois finissant le 31 mars partent du 31 mars précédent, trois mois du 31 décembre.
  const start = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() - months + 1, 0)).toISOString().slice(0, 10);
  const part = r.days.slice(upTo(r, start), upTo(r, end));
  return part.length ? part.reduce((t, x) => t + x.rate, 0) / part.length : rateAt(r, end);
}

/** « T3 2025 » → 2025-09-30 ; « 2025 » → 2025-12-31. */
export function labelEnd(label: string) {
  const y = /\d{4}/.exec(label)?.[0] ?? "", q = Number(/T(\d)/.exec(label)?.[1] ?? 4);
  return `${y}-${["03-31", "06-30", "09-30", "12-31"][q - 1]}`;
}
const finEnd = (f: AnnualFinancials) => f.end ?? labelEnd(f.label ?? String(f.year));

const times = (v: number | null | undefined, r: number | null) => (v == null || r == null ? null : v * r);

export function usdQuote(q: Quote, r: UsdRates | null): Quote {
  if (!r || r.from === COMPANY_CURRENCY) return q;
  const k = r.now;
  return { ...q, price: q.price * k, change: q.change * k, marketCap: q.marketCap * k, yearHigh: q.yearHigh * k, yearLow: q.yearLow * k, currency: COMPANY_CURRENCY };
}

/** Cours passés, chacun au taux de son jour. Les séances d'avant le premier taux connu sont retirées. */
export function usdBars(bars: Bar[], r: UsdRates | null): Bar[] {
  if (!r || r.from === COMPANY_CURRENCY) return bars;
  return bars.flatMap((b) => { const k = rateAt(r, b.time); return k == null ? [] : [{ ...b, open: b.open * k, high: b.high * k, low: b.low * k, close: b.close * k }]; });
}

const FLOWS = ["revenue", "grossProfit", "operatingIncome", "netIncome", "eps", "operatingCashFlow", "capex", "freeCashFlow", "dividendsPaid", "buybacks"] as const;
const STOCKS = ["cash", "totalDebt", "totalEquity"] as const;
const scaleFin = (f: AnnualFinancials, flow: number, stock: number): AnnualFinancials => {
  const o = { ...f };
  for (const k of FLOWS) o[k] = f[k] * flow;
  for (const k of STOCKS) o[k] = f[k] * stock;
  return o;
};
/** Exercices à montrer : flux au taux moyen de la période, bilan au taux de clôture. */
export function usdFin(fin: AnnualFinancials[], r: UsdRates | null, months = 12): AnnualFinancials[] {
  if (!r || r.from === COMPANY_CURRENCY) return fin;
  return fin.map((f) => { const e = finEnd(f); return scaleFin(f, rateAvg(r, e, months) ?? NaN, rateAt(r, e) ?? NaN); });
}
/** Exercices pour les calculs : un seul taux partout, donc des croissances identiques à celles de la devise d'origine. */
export const usdFinFlat = (fin: AnnualFinancials[], r: UsdRates | null) => (!r || r.from === COMPANY_CURRENCY ? fin : fin.map((f) => scaleFin(f, r.now, r.now)));
/** Idem pour des états complets. */
export const usdStatementsFlat = (st: Statements | null, r: UsdRates) => convertStatements(st, r.now, COMPANY_CURRENCY);

/** Taux de chaque colonne d'un état : clôture pour le bilan, moyenne pour le reste. */
export const periodRates = (ends: (string | undefined)[], labels: string[], r: UsdRates, months: number, balance: boolean) =>
  labels.map((l, i) => { const e = ends[i] ?? labelEnd(l); return balance ? rateAt(r, e) : rateAvg(r, e, months); });
export const usdValues = (values: (number | null)[], rates: (number | null)[]) => values.map((v, i) => times(v, rates[i]));

/** Tableau d'un état financier : seuls les montants changent, pas les pourcentages ni les nombres d'actions. */
export function usdView(v: StatementView, r: UsdRates | null, months: number, balance: boolean): StatementView {
  if (!r || r.from === COMPANY_CURRENCY) return v;
  const rates = periodRates(v.cols.map((c) => c.end), v.cols.map((c) => c.label), r, months, balance);
  const conv = (rows: StatementView["main"]) => rows.map((x) => (x.kind === "money" || x.kind === "ps" ? { ...x, values: usdValues(x.values, rates) } : x));
  return { cols: v.cols, main: conv(v.main), extra: conv(v.extra) };
}

/** Résultats trimestriels : taux moyen du trimestre (dernier taux connu pour un trimestre à venir). */
export function usdEarnings(list: Earning[], r: UsdRates | null): Earning[] {
  if (!r || r.from === COMPANY_CURRENCY) return list;
  return list.map((e) => {
    const k = rateAvg(r, labelEnd(e.period), 3);
    return { ...e, epsEst: times(e.epsEst, k), epsAct: times(e.epsAct, k), revEst: times(e.revEst, k), revAct: times(e.revAct, k), fx: k ?? undefined };
  });
}
