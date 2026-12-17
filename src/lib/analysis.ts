import type { AnnualFinancials, Quote } from "./market/types";

export const cagr = (a: number[], years: number): number | null => {
  if (a.length <= years) return null;
  const end = a[a.length - 1], start = a[a.length - 1 - years];
  return end > 0 && start > 0 ? (end / start) ** (1 / years) - 1 : null;
};
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const div = (a: number, b: number) => (b ? a / b : null);

export type Metric = { key: string; label: string; unit: "money" | "perShare" | "pct" | "count"; values: (number | null)[]; growth: boolean };

/** Séries annuelles affichées dans l'onglet Fondamentaux. */
export function metricSeries(f: AnnualFinancials[]): Metric[] {
  const m = (key: string, label: string, unit: Metric["unit"], fn: (x: AnnualFinancials) => number | null, growth = unit !== "pct") => ({ key, label, unit, values: f.map(fn), growth });
  return [
    m("revenue", "Chiffre d'affaires", "money", (x) => x.revenue),
    m("netIncome", "Résultat net", "money", (x) => x.netIncome),
    m("eps", "Bénéfice par action", "perShare", (x) => x.eps),
    m("fcf", "Free cash flow", "money", (x) => x.freeCashFlow),
    m("fcfps", "FCF par action", "perShare", (x) => div(x.freeCashFlow, x.sharesOut)),
    m("gm", "Marge brute", "pct", (x) => div(x.grossProfit, x.revenue)),
    m("om", "Marge opérationnelle", "pct", (x) => div(x.operatingIncome, x.revenue)),
    m("nm", "Marge nette", "pct", (x) => div(x.netIncome, x.revenue)),
    m("roic", "ROIC", "pct", roic),
    m("roe", "ROE", "pct", (x) => div(x.netIncome, x.totalEquity)),
    m("dps", "Dividende par action", "perShare", (x) => div(x.dividendsPaid, x.sharesOut)),
    m("shares", "Actions en circulation", "count", (x) => x.sharesOut, false),
    m("netDebt", "Dette nette", "money", (x) => x.totalDebt - x.cash, false),
    m("buybacks", "Rachats d'actions", "money", (x) => x.buybacks, false),
  ];
}

/** ROIC simplifié : résultat opérationnel après impôt (25 %) / (capitaux propres + dette nette). */
function roic(x: AnnualFinancials) {
  const ic = x.totalEquity + x.totalDebt - x.cash;
  return ic > 0 ? (x.operatingIncome * 0.75) / ic : null;
}

export type RatioGroup = { title: string; items: { label: string; value: number | null; kind: "x" | "pct" | "money" | "years" }[] };

export function ratios(f: AnnualFinancials[], q: Quote): RatioGroup[] {
  const l = f[f.length - 1];
  if (!l) return [];
  const p = q.price, last5 = f.slice(-5);
  const eps = l.eps, fcfps = l.freeCashFlow / l.sharesOut, dps = l.dividendsPaid / l.sharesOut;
  const netDebt = l.totalDebt - l.cash, ev = q.marketCap + netDebt;
  const epsG = cagr(f.map((x) => x.eps), 5);
  const pe = eps > 0 ? p / eps : null;
  return [
    { title: "Valorisation", items: [
      { label: "PER", value: pe, kind: "x" },
      { label: "P/FCF", value: fcfps > 0 ? p / fcfps : null, kind: "x" },
      { label: "PEG (BPA 5 ans)", value: pe && epsG && epsG > 0 ? pe / (epsG * 100) : null, kind: "x" },
      { label: "VE / EBIT", value: l.operatingIncome > 0 ? ev / l.operatingIncome : null, kind: "x" },
      { label: "Rendement FCF", value: fcfps / p, kind: "pct" },
      { label: "Cours / valeur comptable", value: l.totalEquity > 0 ? q.marketCap / l.totalEquity : null, kind: "x" },
    ] },
    { title: "Rentabilité", items: [
      { label: "Marge brute", value: div(l.grossProfit, l.revenue), kind: "pct" },
      { label: "Marge opérationnelle", value: div(l.operatingIncome, l.revenue), kind: "pct" },
      { label: "Marge nette", value: div(l.netIncome, l.revenue), kind: "pct" },
      { label: "Marge FCF", value: div(l.freeCashFlow, l.revenue), kind: "pct" },
      { label: "ROIC", value: roic(l), kind: "pct" },
      { label: "ROIC moyen 5 ans", value: avg(last5.map(roic).filter((x): x is number => x != null)), kind: "pct" },
    ] },
    { title: "Croissance annuelle moyenne", items: [
      { label: "Chiffre d'affaires 5 ans", value: cagr(f.map((x) => x.revenue), 5), kind: "pct" },
      { label: "Chiffre d'affaires 10 ans", value: cagr(f.map((x) => x.revenue), Math.min(9, f.length - 1)), kind: "pct" },
      { label: "BPA 5 ans", value: epsG, kind: "pct" },
      { label: "FCF par action 5 ans", value: cagr(f.map((x) => x.freeCashFlow / x.sharesOut), 5), kind: "pct" },
      { label: "Dividende 5 ans", value: cagr(f.map((x) => x.dividendsPaid / x.sharesOut), 5), kind: "pct" },
      { label: "Nombre d'actions 5 ans", value: f.length > 5 ? (l.sharesOut / f[f.length - 6].sharesOut) ** (1 / 5) - 1 : null, kind: "pct" },
    ] },
    { title: "Bilan et dividende", items: [
      { label: "Dette nette", value: netDebt, kind: "money" },
      { label: "Dette nette / FCF", value: l.freeCashFlow > 0 ? netDebt / l.freeCashFlow : null, kind: "years" },
      { label: "Dette / capitaux propres", value: div(l.totalDebt, l.totalEquity), kind: "x" },
      { label: "Rendement du dividende", value: dps / p, kind: "pct" },
      { label: "Taux de distribution", value: eps > 0 ? dps / eps : null, kind: "pct" },
      { label: "Rendement actionnaire", value: (l.dividendsPaid + l.buybacks) / q.marketCap, kind: "pct" },
    ] },
  ];
}

/** Indicateurs techniques */
export const sma = (a: number[], n: number) => a.map((_, i) => (i < n - 1 ? null : a.slice(i - n + 1, i + 1).reduce((x, y) => x + y, 0) / n));
export function rsi(a: number[], n = 14) {
  const o: (number | null)[] = a.map(() => null);
  let g = 0, l = 0;
  for (let i = 1; i < a.length; i++) {
    const d = a[i] - a[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    if (i >= n) o[i] = 100 - 100 / (1 + g / (l || 1e-9));
  }
  return o;
}

/** DCF sur flux de trésorerie libres par action, avec multiple de sortie. */
export function dcf(i: { fcf0: number; g1: number; g2: number; r: number; exit: number }) {
  let fc = i.fcf0, pv = 0;
  const flows: number[] = [];
  for (let y = 1; y <= 10; y++) {
    fc *= 1 + (y <= 5 ? i.g1 : i.g2);
    const d = fc / (1 + i.r) ** y;
    flows.push(d);
    pv += d;
  }
  const tv = (fc * i.exit) / (1 + i.r) ** 10;
  return { value: pv + tv, pv, tv, flows };
}

/* ---------- Grille des données financières ---------- */

export type ChartUnit = "money" | "perShare" | "pct" | "count" | "x";
export type FinChart = { key: string; title: string; unit: ChartUnit; stacked?: boolean; series: { name: string; color: string; values: (number | null)[] }[] };

// Palette neutre (noir, gris) : seul le rouge reste pour les pertes.
const C = { green: "#171717", indigo: "#525252", rose: "#8a8a8a", teal: "#3f3f3f", amber: "#a3a3a3", red: "#e5484d", sky: "#666666", violet: "#7a7a7a", slate: "#b5b5b5", gold: "#cfcfcf" };

/**
 * Indicateurs affichés en grille. `prices` donne le cours à la clôture de chaque période (valorisation).
 * En trimestriel, le BPA et le FCF de la valorisation sont pris sur 12 mois glissants.
 */
export function finCharts(f: AnnualFinancials[], prices: (number | null)[], quarterly: boolean): FinChart[] {
  const v = (fn: (x: AnnualFinancials, i: number) => number | null) => f.map(fn);
  const ttm = (fn: (x: AnnualFinancials) => number) => f.map((_, i) => (quarterly ? (i >= 3 ? f.slice(i - 3, i + 1).reduce((s, x) => s + fn(x), 0) : null) : fn(f[i])));
  const epsT = ttm((x) => x.eps), fcfT = ttm((x) => x.freeCashFlow);
  const back = quarterly ? 4 : 1;
  return [
    { key: "rev", title: "Chiffre d'affaires", unit: "money", series: [{ name: "Chiffre d'affaires", color: C.green, values: v((x) => x.revenue) }] },
    { key: "growth", title: `Croissance du CA (${quarterly ? "sur un an" : "annuelle"})`, unit: "pct", series: [{ name: "Croissance", color: C.indigo, values: v((x, i) => (i >= back && f[i - back].revenue > 0 ? x.revenue / f[i - back].revenue - 1 : null)) }] },
    { key: "ni", title: "Résultat net", unit: "money", series: [{ name: "Résultat net", color: C.rose, values: v((x) => x.netIncome) }] },
    { key: "fcf", title: "Free cash flow", unit: "money", series: [{ name: "Free cash flow", color: C.amber, values: v((x) => x.freeCashFlow) }] },
    { key: "eps", title: "Bénéfice par action", unit: "perShare", series: [{ name: "BPA", color: C.gold, values: v((x) => x.eps) }] },
    { key: "margins", title: "Marges", unit: "pct", series: [
      { name: "Brute", color: C.sky, values: v((x) => div(x.grossProfit, x.revenue)) },
      { name: "Opérationnelle", color: C.indigo, values: v((x) => div(x.operatingIncome, x.revenue)) },
      { name: "Nette", color: C.violet, values: v((x) => div(x.netIncome, x.revenue)) },
    ] },
    { key: "cashdebt", title: "Trésorerie et dette", unit: "money", series: [
      { name: "Trésorerie", color: C.green, values: v((x) => x.cash) },
      { name: "Dette", color: C.red, values: v((x) => x.totalDebt) },
    ] },
    { key: "dps", title: "Dividende par action", unit: "perShare", series: [{ name: "Dividende", color: C.teal, values: v((x) => div(x.dividendsPaid, x.sharesOut)) }] },
    { key: "roc", title: "Retour aux actionnaires", unit: "money", stacked: true, series: [
      { name: "Dividendes", color: C.teal, values: v((x) => x.dividendsPaid) },
      { name: "Rachats d'actions", color: "#bdbdbd", values: v((x) => x.buybacks) },
    ] },
    { key: "shares", title: "Actions en circulation", unit: "count", series: [{ name: "Actions", color: C.slate, values: v((x) => x.sharesOut || null) }] },
    { key: "returns", title: "Rentabilité", unit: "pct", series: [
      { name: "ROE", color: C.sky, values: v((x) => (quarterly ? null : div(x.netIncome, x.totalEquity))) },
      { name: "ROIC", color: C.violet, values: v((x) => (quarterly ? null : roic(x))) },
    ].filter((s) => s.values.some((y) => y != null)) },
    { key: "valuation", title: "Valorisation", unit: "x", series: [
      { name: "PER", color: C.indigo, values: prices.map((p, i) => (p && epsT[i] && epsT[i]! > 0 ? p / epsT[i]! : null)) },
      { name: "Prix / FCF", color: C.amber, values: prices.map((p, i) => (p && fcfT[i] && fcfT[i]! > 0 && f[i].sharesOut ? (p * f[i].sharesOut) / fcfT[i]! : null)) },
    ] },
  ].filter((c) => c.series.length && c.series.some((s) => s.values.some((y) => y != null && y !== 0))) as FinChart[];
}
