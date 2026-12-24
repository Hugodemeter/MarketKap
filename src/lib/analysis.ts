import type { AnnualFinancials, Quote, Statements } from "./market/types";
import { line } from "./market/statements";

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

/** Ratios historiques, exercice par exercice, calculés sur les états complets et le cours de fin d'exercice. `step` : périodes par an (4 en trimestriel). */
/** `flow` : montant de la période (converti au taux moyen), sinon montant à la date de clôture. */
export type RatioRow = { label: string; kind: "x" | "pct" | "days" | "money"; flow?: boolean; values: (number | null)[] };
export type RatioTable = { title: string; rows: RatioRow[] };

export function ratioHistory(st: Statements, prices: (number | null)[], step = 1): RatioTable[] {
  const n = st.labels.length;
  const L = (k: string) => line(st, k);
  const rev = L("revenue"), gp = L("grossProfit"), op = L("operatingIncome"), ni = L("netIncome"), ebitda = L("ebitda"), intE = L("interestExpense"), tax = L("incomeTax"), pre = L("pretax");
  const shD = L("sharesDiluted"), shO = L("sharesOut"), cogs = L("costOfRevenue"), rnd = L("rnd"), sbc = L("sbc");
  const cash = L("cash"), sti = L("shortInvest"), rec = L("receivables"), inv = L("inventory"), ca = L("currentAssets"), ta = L("totalAssets"), pay = L("payables");
  const cl = L("currentLiabilities"), sd = L("shortDebt"), ld = L("longDebt"), tl = L("totalLiabilities"), eq = L("equity");
  const ocf = L("ocf"), capex = L("capex"), fcf = L("fcf"), divs = L("dividends"), bb = L("buybacks");
  const v = (a: (number | null)[], i: number) => (a[i] == null ? null : a[i]!);
  // BPA publié, sinon résultat net / nombre d'actions (sources sans BPA, ex. certains comptes IFRS chez Yahoo).
  const epsRaw = L("epsDiluted"), epsB = L("epsBasic");
  const eps = epsRaw.map((x, i) => x ?? epsB[i] ?? (ni[i] != null && (shD[i] ?? shO[i]) ? ni[i]! / (shD[i] ?? shO[i])! : null));
  const d = (a: number | null, b: number | null) => (a != null && b != null && b !== 0 && Number.isFinite(a / b) ? a / b : null);
  const pos = (a: number | null, b: number | null) => (b != null && b > 0 ? d(a, b) : null);
  const S = (f: (i: number) => number | null) => Array.from({ length: n }, (_, i) => f(i));
  const shares = (i: number) => v(shO, i) ?? v(shD, i);
  const mcap = (i: number) => (prices[i] != null && shares(i) ? prices[i]! * shares(i)! : null);
  const td = L("totalDebt");
  const debt = (i: number) => v(td, i) ?? ((v(sd, i) ?? 0) + (v(ld, i) ?? 0) || null);
  const netDebt = (i: number) => (debt(i) ?? 0) - (v(cash, i) ?? 0) - (v(sti, i) ?? 0);
  const ev = (i: number) => (mcap(i) == null ? null : mcap(i)! + netDebt(i));
  const avg = (a: (number | null)[], i: number) => (i >= step && a[i] != null && a[i - step] != null ? (a[i]! + a[i - step]!) / 2 : v(a, i));
  const yoy = (a: (number | null)[]) => S((i) => (i >= step && a[i - step] != null && a[i - step]! > 0 && a[i] != null ? a[i]! / a[i - step]! - 1 : null));
  const taxRate = (i: number) => { const t = pos(v(tax, i), v(pre, i)); return t != null && t >= 0 && t < 0.5 ? t : 0.21; };
  const dps = (i: number) => (divs[i] != null && shares(i) ? Math.abs(divs[i]!) / shares(i)! : null);
  const fcfps = (i: number) => (fcf[i] != null && shares(i) ? fcf[i]! / shares(i)! : null);

  const T: RatioTable[] = [
    { title: "Valorisation (cours de fin d'exercice)", rows: [
      { label: "PER", kind: "x", values: S((i) => pos(prices[i], v(eps, i))) },
      { label: "Cours / ventes", kind: "x", values: S((i) => pos(mcap(i), v(rev, i))) },
      { label: "Cours / valeur comptable", kind: "x", values: S((i) => pos(mcap(i), v(eq, i))) },
      { label: "Cours / FCF", kind: "x", values: S((i) => pos(mcap(i), v(fcf, i))) },
      { label: "Cours / flux d'exploitation", kind: "x", values: S((i) => pos(mcap(i), v(ocf, i))) },
      { label: "VE / CA", kind: "x", values: S((i) => pos(ev(i), v(rev, i))) },
      { label: "VE / EBITDA", kind: "x", values: S((i) => pos(ev(i), v(ebitda, i))) },
      { label: "VE / EBIT", kind: "x", values: S((i) => pos(ev(i), v(op, i))) },
      { label: "Rendement FCF", kind: "pct", values: S((i) => pos(fcfps(i), prices[i])) },
      { label: "Rendement bénéficiaire", kind: "pct", values: S((i) => pos(v(eps, i), prices[i])) },
      { label: "Rendement du dividende", kind: "pct", values: S((i) => pos(dps(i), prices[i])) },
      { label: "Capitalisation", kind: "money", values: S(mcap) },
      { label: "Valeur d'entreprise", kind: "money", values: S(ev) },
    ] },
    { title: "Rentabilité", rows: [
      { label: "Marge brute", kind: "pct", values: S((i) => pos(v(gp, i), v(rev, i))) },
      { label: "Marge EBITDA", kind: "pct", values: S((i) => pos(v(ebitda, i), v(rev, i))) },
      { label: "Marge opérationnelle", kind: "pct", values: S((i) => pos(v(op, i), v(rev, i))) },
      { label: "Marge nette", kind: "pct", values: S((i) => pos(v(ni, i), v(rev, i))) },
      { label: "Marge FCF", kind: "pct", values: S((i) => pos(v(fcf, i), v(rev, i))) },
      { label: "ROE (rentabilité des capitaux propres)", kind: "pct", values: S((i) => pos(v(ni, i), avg(eq, i))) },
      { label: "ROA (rentabilité de l'actif)", kind: "pct", values: S((i) => pos(v(ni, i), avg(ta, i))) },
      { label: "ROIC (capitaux investis)", kind: "pct", values: S((i) => { const ic = (v(eq, i) ?? 0) + netDebt(i); return op[i] == null ? null : pos(op[i]! * (1 - taxRate(i)), ic); }) },
      { label: "ROCE (capitaux employés)", kind: "pct", values: S((i) => pos(v(op, i), ta[i] != null && cl[i] != null ? ta[i]! - cl[i]! : null)) },
      { label: "Taux d'imposition effectif", kind: "pct", values: S((i) => pos(v(tax, i), v(pre, i))) },
    ] },
    { title: "Croissance sur un an", rows: [
      { label: "Chiffre d'affaires", kind: "pct", values: yoy(rev) },
      { label: "Marge brute", kind: "pct", values: yoy(gp) },
      { label: "Résultat opérationnel", kind: "pct", values: yoy(op) },
      { label: "EBITDA", kind: "pct", values: yoy(ebitda) },
      { label: "Résultat net", kind: "pct", values: yoy(ni) },
      { label: "BPA dilué", kind: "pct", values: yoy(eps) },
      { label: "Free cash flow", kind: "pct", values: yoy(fcf) },
      { label: "Dividende par action", kind: "pct", values: yoy(S(dps)) },
      { label: "Nombre d'actions", kind: "pct", values: S((i) => (i >= step && shares(i) && shares(i - step) ? shares(i)! / shares(i - step)! - 1 : null)) },
    ] },
    { title: "Solidité financière", rows: [
      { label: "Liquidité générale (actif / passif courant)", kind: "x", values: S((i) => pos(v(ca, i), v(cl, i))) },
      { label: "Liquidité réduite (hors stocks)", kind: "x", values: S((i) => pos(ca[i] != null ? ca[i]! - (v(inv, i) ?? 0) : null, v(cl, i))) },
      { label: "Ratio de trésorerie", kind: "x", values: S((i) => pos((v(cash, i) ?? 0) + (v(sti, i) ?? 0) || null, v(cl, i))) },
      { label: "Dette / capitaux propres", kind: "x", values: S((i) => pos(debt(i), v(eq, i))) },
      { label: "Dette nette / EBITDA", kind: "x", values: S((i) => pos(netDebt(i), v(ebitda, i))) },
      { label: "Dette / actif", kind: "pct", values: S((i) => pos(debt(i), v(ta, i))) },
      { label: "Passif / actif", kind: "pct", values: S((i) => pos(v(tl, i), v(ta, i))) },
      { label: "Couverture des intérêts (EBIT / intérêts)", kind: "x", values: S((i) => (intE[i] ? pos(v(op, i), Math.abs(intE[i]!)) : null)) },
      { label: "Dette nette", kind: "money", values: S((i) => (debt(i) == null && cash[i] == null ? null : netDebt(i))) },
    ] },
    { title: "Efficacité", rows: [
      { label: "Rotation de l'actif", kind: "x", values: S((i) => pos(v(rev, i), avg(ta, i))) },
      { label: "Rotation des stocks", kind: "x", values: S((i) => (cogs[i] ? pos(Math.abs(cogs[i]!), avg(inv, i)) : null)) },
      { label: "Délai de paiement clients", kind: "days", values: S((i) => { const r = pos(avg(rec, i), v(rev, i)); return r == null ? null : r * 365; }) },
      { label: "Délai de paiement fournisseurs", kind: "days", values: S((i) => { const r = cogs[i] ? pos(avg(pay, i), Math.abs(cogs[i]!)) : null; return r == null ? null : r * 365; }) },
      { label: "Capex / CA", kind: "pct", values: S((i) => (capex[i] == null ? null : pos(Math.abs(capex[i]!), v(rev, i)))) },
      { label: "R&D / CA", kind: "pct", values: S((i) => pos(v(rnd, i), v(rev, i))) },
      { label: "Rémunération en actions / CA", kind: "pct", values: S((i) => pos(v(sbc, i), v(rev, i))) },
      { label: "Conversion du résultat en FCF", kind: "pct", values: S((i) => pos(v(fcf, i), v(ni, i))) },
    ] },
    { title: "Rémunération de l'actionnaire", rows: [
      { label: "Taux de distribution", kind: "pct", values: S((i) => (divs[i] ? pos(Math.abs(divs[i]!), v(ni, i)) : null)) },
      { label: "Dividendes / FCF", kind: "pct", values: S((i) => (divs[i] ? pos(Math.abs(divs[i]!), v(fcf, i)) : null)) },
      { label: "Rachats d'actions / FCF", kind: "pct", values: S((i) => (bb[i] ? pos(Math.abs(bb[i]!), v(fcf, i)) : null)) },
      { label: "Rendement actionnaire (dividendes + rachats)", kind: "pct", values: S((i) => (divs[i] || bb[i] ? pos(Math.abs(divs[i] ?? 0) + Math.abs(bb[i] ?? 0), mcap(i)) : null)) },
      { label: "Dividende par action", kind: "money", flow: true, values: S(dps) },
      { label: "FCF par action", kind: "money", flow: true, values: S(fcfps) },
      { label: "Valeur comptable par action", kind: "money", values: S((i) => (eq[i] != null && shares(i) ? eq[i]! / shares(i)! : null)) },
    ] },
  ];
  return T.map((t) => ({ ...t, rows: t.rows.filter((r) => r.values.some((x) => x != null && Number.isFinite(x))) })).filter((t) => t.rows.length);
}

/**
 * Ratios « aujourd'hui », définis comme Stock Analysis : flux sur les 12 derniers mois, dernier bilan publié,
 * capitalisation au cours actuel. Dette totale = court terme + long terme + dettes locatives ;
 * dette nette = dette totale − trésorerie − placements à court terme ; VE = capitalisation + dette nette.
 * `q` (trimestres) sert aux moyennes de bilan sur un an et à la croissance sur un an ; `annual` aux croissances sur 3 et 5 ans.
 */
export function currentRatios(o: { ttm: Statements | null; q: Statements | null; annual: Statements | null; quote: Quote; forwardPE?: number | null; peg?: number | null }): RatioGroup[] {
  const { ttm, q, annual, quote } = o;
  if (!ttm) return [];
  const T = (k: string) => line(ttm, k)[0] ?? null;
  const price = quote.price, mcap = quote.marketCap > 0 ? quote.marketCap : null;
  const d = (a: number | null, b: number | null) => (a != null && b != null && b !== 0 && Number.isFinite(a / b) ? a / b : null);
  const pos = (a: number | null, b: number | null) => (b != null && b > 0 ? d(a, b) : null);
  const rev = T("revenue"), gp = T("grossProfit"), op = T("operatingIncome"), ni = T("netIncome"), ebitda = T("ebitda");
  // BPA 12 mois : somme des BPA trimestriels publiés, sinon résultat net / nombre moyen d'actions dilué.
  const shForEps = T("sharesDiluted") ?? T("sharesBasic") ?? T("sharesOut");
  const eps = T("epsDiluted") ?? T("epsBasic") ?? (ni != null && shForEps ? ni / shForEps : null);
  const ocf = T("ocf"), fcf = T("fcf"), divs = T("dividends"), tax = T("incomeTax"), pre = T("pretax"), cogs = T("costOfRevenue");
  const cash = T("cash"), sti = T("shortInvest") ?? 0, rec = T("receivables"), ca = T("currentAssets"), cl = T("currentLiabilities");
  const debt = T("totalDebt"), eq = T("equity"), ta = T("totalAssets"), gw = T("goodwill") ?? 0, intg = T("intangibles") ?? 0;
  const netDebt = debt != null || cash != null ? (debt ?? 0) - (cash ?? 0) - sti : null;
  const ev = mcap != null && netDebt != null ? mcap + netDebt : mcap;
  // Moyenne du bilan sur un an (dernier trimestre et même trimestre un an plus tôt), comme Stock Analysis.
  const n = q?.labels.length ?? 0;
  const yearAgo = (k: string) => (q && n >= 5 ? line(q, k)[n - 5] ?? null : null);
  const avg = (k: string) => { const a = T(k), b = yearAgo(k); return a != null && b != null ? (a + b) / 2 : a; };
  const ic = (eqv: number | null, debtv: number | null, cashv: number | null, stiv: number | null) => (eqv == null ? null : eqv + (debtv ?? 0) - (cashv ?? 0) - (stiv ?? 0));
  const icNow = ic(eq, debt, cash, sti);
  const taxRate = (() => { const t = pos(tax, pre); return t != null && t >= 0 && t < 0.5 ? t : 0.21; })();
  const ceNow = ta != null && cl != null ? ta - cl : null;
  // Même série des deux côtés (actions en circulation), sinon la comparaison n'a pas de sens ; variation absurde (> 20 %) écartée.
  const sharesNow = T("sharesOut") ?? T("sharesDiluted"), sharesAgo0 = T("sharesOut") != null ? yearAgo("sharesOut") : yearAgo("sharesDiluted");
  const sharesAgo = sharesNow && sharesAgo0 && Math.abs(sharesNow / sharesAgo0 - 1) < 0.2 ? sharesAgo0 : null;
  const dps = divs != null && sharesNow ? Math.abs(divs) / sharesNow : null;
  // Croissance sur un an des 12 derniers mois (8 trimestres nécessaires).
  const ttmPrev = (k: string) => { if (!q || n < 8) return null; const v = line(q, k).slice(n - 8, n - 4); return v.some((x) => x == null) ? null : v.reduce((a, b) => a! + b!, 0)!; };
  const g1 = (k: string, now: number | null) => { const p = ttmPrev(k); return now != null && p != null && p > 0 ? now / p - 1 : null; };
  const epsPrev = (() => { const a = ttmPrev("epsDiluted"); if (a != null) return a; const nip = ttmPrev("netIncome"); const sh = q && n >= 8 ? line(q, "sharesDiluted")[n - 5] : null; return nip != null && sh ? nip / sh : null; })();
  const A = (k: string) => (annual ? line(annual, k) : []);
  const cg = (k: string, y: number) => { const s = A(k).filter((v): v is number => v != null); return cagr(s, y); };
  const pe = pos(price, eps);
  // PEG sur la croissance historique du BPA (5 ans, sinon 3 ans) : aucune source gratuite d'estimations d'analystes.
  const epsG5 = cg("epsDiluted", 5) ?? cg("epsBasic", 5) ?? cg("epsDiluted", 3) ?? cg("epsBasic", 3);
  return [
    { title: "Valorisation", items: [
      { label: "Capitalisation", value: mcap, kind: "money" },
      { label: "Valeur d'entreprise", value: ev, kind: "money" },
      { label: "PER (12 m)", value: pe, kind: "x" },
      ...(o.forwardPE != null ? [{ label: "PER prévisionnel", value: o.forwardPE, kind: "x" as const }] : []),
      ...(o.peg != null ? [{ label: "PEG", value: o.peg, kind: "x" as const }] : []),
      { label: "Cours / ventes", value: pos(mcap, rev), kind: "x" },
      { label: "Cours / valeur comptable", value: pos(mcap, eq), kind: "x" },
      { label: "Cours / actif net tangible", value: eq != null ? pos(mcap, eq - gw - intg) : null, kind: "x" },
      { label: "Cours / FCF", value: pos(mcap, fcf), kind: "x" },
      { label: "Cours / flux d'exploitation", value: pos(mcap, ocf), kind: "x" },
      { label: "VE / CA", value: pos(ev, rev), kind: "x" },
      { label: "VE / EBITDA", value: pos(ev, ebitda), kind: "x" },
      { label: "VE / EBIT", value: pos(ev, op), kind: "x" },
      { label: "VE / FCF", value: pos(ev, fcf), kind: "x" },
      { label: "Rendement bénéficiaire", value: pos(eps, price), kind: "pct" },
      { label: "Rendement FCF", value: pos(fcf, mcap), kind: "pct" },
    ] },
    { title: "Rentabilité (12 derniers mois)", items: [
      { label: "Marge brute", value: pos(gp, rev), kind: "pct" },
      { label: "Marge opérationnelle", value: pos(op, rev), kind: "pct" },
      { label: "Marge EBITDA", value: pos(ebitda, rev), kind: "pct" },
      { label: "Marge nette", value: pos(ni, rev), kind: "pct" },
      { label: "Marge FCF", value: pos(fcf, rev), kind: "pct" },
      { label: "ROE", value: pos(ni, avg("equity")), kind: "pct" },
      { label: "ROA", value: pos(ni, avg("totalAssets")), kind: "pct" },
      { label: "ROIC", value: op != null ? pos(op * (1 - taxRate), icNow) : null, kind: "pct" },
      { label: "ROCE", value: pos(op, ceNow), kind: "pct" },
      { label: "Taux d'imposition effectif", value: pos(tax, pre), kind: "pct" },
    ] },
    { title: "Croissance", items: [
      { label: "Chiffre d'affaires (12 m, sur un an)", value: g1("revenue", rev), kind: "pct" },
      { label: "BPA dilué (12 m, sur un an)", value: eps != null && epsPrev != null && epsPrev > 0 ? eps / epsPrev - 1 : null, kind: "pct" },
      { label: "Chiffre d'affaires, 3 ans par an", value: cg("revenue", 3), kind: "pct" },
      { label: "Chiffre d'affaires, 5 ans par an", value: cg("revenue", 5), kind: "pct" },
      { label: "BPA dilué, 5 ans par an", value: epsG5, kind: "pct" },
      { label: "Free cash flow, 5 ans par an", value: cg("fcf", 5), kind: "pct" },
    ] },
    { title: "Bilan et solidité", items: [
      { label: "Trésorerie et placements", value: cash != null ? cash + sti : null, kind: "money" },
      { label: "Dette totale (loyers compris)", value: debt, kind: "money" },
      { label: "Dette nette", value: netDebt, kind: "money" },
      { label: "Dette / capitaux propres", value: debt != null ? pos(debt, eq) : null, kind: "x" },
      { label: "Dette / EBITDA", value: debt != null ? pos(debt, ebitda) : null, kind: "x" },
      { label: "Dette nette / EBITDA", value: pos(netDebt, ebitda), kind: "x" },
      { label: "Dette / FCF", value: debt != null ? pos(debt, fcf) : null, kind: "years" },
      { label: "Liquidité générale", value: pos(ca, cl), kind: "x" },
      { label: "Liquidité immédiate (quick ratio)", value: cash != null ? pos(cash + sti + (rec ?? 0), cl) : null, kind: "x" },
      { label: "Rotation de l'actif", value: pos(rev, avg("totalAssets")), kind: "x" },
      { label: "Rotation des stocks", value: cogs != null ? pos(Math.abs(cogs), avg("inventory")) : null, kind: "x" },
    ] },
    { title: "Dividende et actionnaires", items: [
      { label: "Rendement du dividende", value: pos(dps, price), kind: "pct" },
      { label: "Taux de distribution", value: divs != null ? pos(Math.abs(divs), ni) : null, kind: "pct" },
      { label: "Rendement des rachats (baisse du nombre d'actions)", value: sharesNow && sharesAgo ? 1 - sharesNow / sharesAgo : null, kind: "pct" },
      { label: "Rendement total pour l'actionnaire", value: pos(dps, price) != null || (sharesNow && sharesAgo) ? (pos(dps, price) ?? 0) + (sharesNow && sharesAgo ? 1 - sharesNow / sharesAgo : 0) : null, kind: "pct" },
    ] },
  ].map((g) => ({ ...g, items: g.items.filter((i) => i.value != null || i.label.startsWith("PER")) })).filter((g) => g.items.some((i) => i.value != null)) as RatioGroup[];
}
