import { ratioHistory, type RatioTable } from "@/lib/analysis";
import { line } from "./statements";
import { labelEnd } from "./usd";
import type { Bar, StatementLine, Statements } from "./types";

/**
 * Page « Graphiques » de Finances : un petit graphique par chiffre ou par ratio, du plus ancien au plus récent.
 * Tout vient des comptes publiés et du cours de bourse ; une donnée absente ne donne pas de case.
 */
export type TileKind = "money" | "ps" | "shares" | "pct" | "x";
export type Tile = { title: string; kind: TileKind; currency: string; note?: string; /** Étiquettes propres à la case (prévisions) : la durée choisie ne s'y applique pas. */ labels?: string[]; /** Repère en pointillés. */ mark?: number; series: { name: string; color: string; values: (number | null)[] }[] };
export type TileGroup = { title: string; tiles: Tile[] };

type S = (number | null)[];
// Montants en bleu électrique, ratios en bleu clair (charte).
const AMOUNT = "#0E2EFF", RATIO = "#8093FF", SECOND = "#C3CCFF";
const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);

/** États « 12 derniers mois » à la fin de chaque trimestre : flux des 4 derniers trimestres, bilan du trimestre. */
function rolling(q: Statements): Statements {
  const flow = (l: StatementLine): StatementLine => (l.kind === "shares" ? l : {
    ...l, values: l.values.map((_, i) => { const w = l.values.slice(Math.max(0, i - 3), i + 1); return w.length === 4 && w.every(isNum) ? w.reduce<number>((a, b) => a + b!, 0) : null; }),
  });
  return { ...q, income: q.income.map(flow), cashflow: q.cashflow.map(flow) };
}

export function buildTiles(o: {
  annual: Statements | null; q: Statements | null; ttm: Statements | null; quarterly: boolean;
  /** Montants publiés → devise affichée : taux moyen des `months` mois terminés à chaque date, ou taux de clôture si 0. */
  toUsd: (values: S, ends: string[], months: number) => S;
  /** Estimations d'analystes, reprises telles quelles du fournisseur. */ forwardPE?: number | null; peg?: number | null;
  /** Cours dans la devise des comptes : les ratios s'y calculent, avant conversion. Null si le taux est introuvable. */
  pricesAt: (st: Statements) => S; price: number | null; /** Devise affichée. */ currency: string; /** Compte gratuit : nombre de périodes envoyées. */ keep?: number;
}): { labels: string[]; groups: TileGroup[] } {
  const st = o.quarterly ? o.q : o.annual;
  if (!st) return { labels: [], groups: [] };
  const n = st.labels.length, cur = o.currency, months = o.quarterly ? 3 : 12;
  const ttmEnd = o.ttm?.ends?.[0] ?? "", useTtm = !o.quarterly && !!o.ttm && ttmEnd > (st.ends?.[n - 1] ?? "") && (!o.ttm.currency || !st.currency || o.ttm.currency === st.currency);
  const from = o.keep != null && n > o.keep ? n - o.keep : 0;
  const labels = [...st.labels.slice(from), ...(useTtm ? ["TTM"] : [])];
  const ends = [...(st.ends ?? st.labels.map(labelEnd)).slice(from), ...(useTtm ? [ttmEnd] : [])];

  const get = (key: string, abs = false): S => [...line(st, key).slice(from), ...(useTtm ? [line(o.ttm, key)[0] ?? null] : [])].map((v) => (isNum(v) ? (abs ? Math.abs(v) : v) : null));
  const own = ratioHistory(st, o.pricesAt(st), o.quarterly ? 4 : 1);
  const roll = o.q && o.q.labels.length >= 4 ? rolling(o.q) : null;
  const year = roll ? ratioHistory(roll, o.quarterly ? o.pricesAt(roll) : [...o.pricesAt(roll).slice(0, -1), o.price], 4)
    // Pas de trimestres (beaucoup de sociétés européennes) : les 12 derniers mois publiés donnent la dernière valeur.
    : o.ttm ? ratioHistory(o.ttm, [o.price]) : [];
  const row = (t: RatioTable[], table: string, label: string): S | null => t.find((x) => x.title.startsWith(table))?.rows.find((r) => r.label.startsWith(label))?.values ?? null;
  /** `y` : en trimestriel, valeur prise sur les 12 derniers mois (un PER sur un seul trimestre n'a pas de sens). */
  const ratio = (table: string, label: string, y: boolean): S => {
    const last = row(year, table, label);
    if (o.quarterly) return ((y ? last : row(own, table, label)) ?? st.labels.map(() => null)).slice(from);
    return [...(row(own, table, label) ?? st.labels.map(() => null)).slice(from), ...(useTtm ? [last?.at(-1) ?? null] : [])];
  };

  /** `m` : mois couverts par le montant, 0 pour un montant de bilan. */
  const amt = (title: string, key: string, kind: TileKind = "money", abs = false, m = months): Tile => {
    const v = get(key, abs);
    return { title, kind, currency: cur, series: [{ name: title, color: AMOUNT, values: kind === "shares" ? v : o.toUsd(v, ends, m) }] };
  };
  const rat = (title: string, table: string, label: string, kind: TileKind = "pct", y = true, m = 12): Tile => {
    const v = ratio(table, label, y);
    return { title, kind, currency: cur, note: o.quarterly && y ? "12 mois" : undefined, series: [{ name: title, color: RATIO, values: kind === "ps" ? o.toUsd(v, ends, m) : v }] };
  };
  const cash = get("cash").map((c, i) => (c == null ? null : c + (get("shortInvest")[i] ?? 0)));
  const shares = ["sharesDiluted", "sharesBasic", "sharesOut"].find((k) => line(st, k).some(isNum)) ?? "sharesOut";

  // BPA non publié pour une période (souvent TTM) : résultat net / nombre moyen d'actions, comme dans les tableaux.
  const ni = get("netIncome"), sh = get(shares).map((v, i) => v ?? get("sharesOut")[i]), epsB = get("epsBasic");
  const eps = get("epsDiluted").map((v, i) => v ?? epsB[i] ?? (ni[i] != null && sh[i] ? ni[i]! / sh[i]! : null));

  // Prévisions : une seule valeur connue, celle du jour. Le Forward PE est comparé au PER des 12 derniers mois.
  const peNow = o.ttm ? row(ratioHistory(o.ttm, [o.price]), "Valorisation", "PER")?.[0] ?? null : null;
  const fwd = (title: string, now: [string, number | null] | null, v: number | null | undefined, mark?: number): Tile[] => (isNum(v) && v > 0
    ? [{ title, kind: "x", currency: cur, mark, labels: [...(now && isNum(now[1]) ? [now[0]] : []), "Forward"], series: [{ name: now ? "PE Ratio" : title, color: RATIO, values: [...(now && isNum(now[1]) ? [now[1]] : []), v] }] }] : []);

  const groups: TileGroup[] = [
    { title: "Croissance et bénéfices", tiles: [
      amt("Revenue", "revenue"), rat("Revenue Growth", "Croissance", "Chiffre d'affaires", "pct", false), amt("Gross Profit", "grossProfit"), amt("EBITDA", "ebitda"),
      amt("Operating Income", "operatingIncome"), amt("Net Income", "netIncome"), { title: "EPS", kind: "ps", currency: cur, series: [{ name: "EPS", color: AMOUNT, values: o.toUsd(eps, ends, months) }] },
    ] },
    { title: "Trésorerie", tiles: [
      amt("Operating Cash Flow", "ocf"), amt("Free Cash Flow", "fcf"), amt("CAPEX", "capex", "money", true),
      amt("Research & Development", "rnd"), amt("Stock-Based Compensation", "sbc"),
    ] },
    { title: "Marges et rentabilité", tiles: [
      rat("Gross Margin", "Rentabilité", "Marge brute", "pct", false), rat("Operating Margin", "Rentabilité", "Marge opérationnelle", "pct", false), rat("Profit Margin", "Rentabilité", "Marge nette", "pct", false),
      rat("Free Cash Flow Margin", "Rentabilité", "Marge FCF", "pct", false), rat("ROE", "Rentabilité", "ROE"), rat("ROIC", "Rentabilité", "ROIC"),
    ] },
    { title: "Valorisation", tiles: [
      rat("PE Ratio", "Valorisation", "PER", "x"), ...fwd("Forward PE", ["TTM", peNow], o.forwardPE), ...fwd("PEG Ratio", null, o.peg, 1),
      rat("EV / EBITDA", "Valorisation", "VE / EBITDA", "x"), rat("EV / Sales", "Valorisation", "VE / CA", "x"), rat("Price / Book", "Valorisation", "Cours / valeur comptable", "x"), rat("FCF Yield", "Valorisation", "Rendement FCF"),
    ] },
    { title: "Bilan", tiles: [
      { title: "Cash & Debt", kind: "money", currency: cur, series: [{ name: "Cash", color: AMOUNT, values: o.toUsd(cash, ends, 0) }, { name: "Debt", color: SECOND, values: o.toUsd(get("totalDebt"), ends, 0) }] },
      amt("Net Debt", "netDebt", "money", false, 0), amt("Total Assets", "totalAssets", "money", false, 0), amt("Shareholders' Equity", "equity", "money", false, 0),
      rat("Debt / Equity", "Solidité", "Dette / capitaux propres", "x"), rat("Net Debt / EBITDA", "Solidité", "Dette nette / EBITDA", "x"), rat("Current Ratio", "Solidité", "Liquidité générale", "x"), rat("Debt / Assets", "Solidité", "Dette / actif"),
    ] },
    { title: "Actionnaires", tiles: [
      rat("Dividends", "Rémunération", "Dividende par action", "ps"), rat("Dividend Yield", "Valorisation", "Rendement du dividende"), rat("Payout Ratio", "Rémunération", "Taux de distribution"), amt("Dividends Paid", "dividends", "money", true),
      amt("Share Buybacks", "buybacks", "money", true), rat("Shareholder Yield", "Rémunération", "Rendement actionnaire"), amt("Shares Outstanding", shares, "shares"), rat("Book Value Per Share", "Rémunération", "Valeur comptable", "ps", true, 0),
    ] },
  ];
  const full = (t: Tile) => ({ ...t, series: t.series.map((s) => ({ ...s, values: s.values.map((v) => (isNum(v) ? v : null)) })).filter((s) => s.values.some((v) => v)) });
  return { labels, groups: groups.map((g) => ({ ...g, tiles: g.tiles.map(full).filter((t) => t.labels || t.series.some((s) => s.values.filter(isNum).length > 1)) })).filter((g) => g.tiles.length) };
}

/** Cours allégé pour la case « Price » : la dernière séance de chaque semaine. */
export const priceSeries = (bars: Bar[]): [string, number][] => {
  const week = (t: string) => Math.floor((Date.parse(t) / 86400_000 + 3) / 7); // semaine du lundi au dimanche
  return bars.filter((b, i) => i === bars.length - 1 || week(b.time) !== week(bars[i + 1].time)).map((b) => [b.time, b.close]);
};
