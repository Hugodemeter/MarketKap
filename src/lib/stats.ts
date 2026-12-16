import "server-only";
import type { Transaction } from "@/db/schema";
import { BASE_CURRENCY, market } from "./market";
import type { Bar, Quote } from "./market/types";
import { positionsFrom, quantityAt } from "./portfolio";

export type Row = {
  symbol: string; name: string; sector: string; currency: string; quantity: number; avgCost: number;
  price: number; value: number; cost: number; gain: number; gainPct: number; day: number; dividends: number; spark: number[]; logo?: string;
};

/** Valorisation d'un ensemble de transactions (un portefeuille ou tous) dans la devise de référence. */
export async function portfolioStats(txs: Transaction[]) {
  const base = BASE_CURRENCY;
  const positions = positionsFrom(txs);
  const open = positions.filter((p) => p.quantity > 0);
  const symbols = [...new Set(txs.map((t) => t.symbol))];
  const currencies = [...new Set(positions.map((p) => p.currency))];

  const [quotes, fxList, profiles, fins, hists] = await Promise.all([
    market.quotes(open.map((p) => p.symbol)).catch(() => [] as Quote[]),
    Promise.all(currencies.map(async (c) => [c, await market.fx(c, base).catch(() => NaN)] as const)),
    Promise.all(open.map((p) => market.profile(p.symbol).catch(() => null))),
    Promise.all(open.map((p) => market.financials(p.symbol).catch(() => []))),
    Promise.all(symbols.map((s) => market.history(s, 1).catch(() => [] as Bar[]))),
  ]);
  const fx = Object.fromEntries(fxList);
  const qOf = Object.fromEntries(quotes.map((q) => [q.symbol, q]));
  const histOf = Object.fromEntries(symbols.map((s, i) => [s, hists[i]]));

  const rows: Row[] = open.map((p, i) => {
    const q = qOf[p.symbol], rate = fx[p.currency] ?? NaN;
    const last = txs.filter((t) => t.symbol === p.symbol).sort((a, b) => b.tradeDate.localeCompare(a.tradeDate) || +b.createdAt - +a.createdAt)[0];
    const price = q && isFinite(q.price) ? q.price : last?.price ?? NaN, value = p.quantity * price * rate, cost = p.invested * rate;
    const f = fins[i].at(-1);
    const dps = f ? f.dividendsPaid / f.sharesOut : 0;
    const h = histOf[p.symbol] ?? [];
    const spark = h.filter((_, k) => k % 5 === 0 || k === h.length - 1).slice(-52).map((b) => b.close);
    return {
      ...p, name: q?.name ?? p.symbol, sector: profiles[i]?.sector || "Autre", price, value, cost, gain: value - cost,
      gainPct: price / p.avgCost - 1, day: q && isFinite(q.changePct) ? q.changePct : 0, dividends: p.quantity * dps * rate, spark, logo: profiles[i]?.logo ?? market.logo(p.symbol),
    };
  }).sort((a, b) => b.value - a.value);

  const total = rows.reduce((s, r) => s + (r.value || 0), 0);
  const cost = rows.reduce((s, r) => s + r.cost, 0);
  const day = rows.reduce((s, r) => s + (r.value * r.day) / (1 + r.day) || 0, 0);
  const divs = rows.reduce((s, r) => s + r.dividends, 0);
  const realized = positions.reduce((s, p) => s + p.realized * (fx[p.currency] ?? 1), 0);

  const bySector = new Map<string, number>();
  rows.forEach((r) => bySector.set(r.sector, (bySector.get(r.sector) ?? 0) + r.value));
  const sectors = [...bySector].sort((a, b) => b[1] - a[1]);

  // Historique sur un an : quantités détenues à chaque date × cours de clôture (taux de change actuel).
  const dates = [...new Set(hists.flat().map((b) => b.time))].sort();
  const points = dates.map((d) => ({ time: d, value: 0, invested: 0 }));
  symbols.forEach((s, k) => {
    const closes = new Map(hists[k].map((b) => [b.time, b.close]));
    const qty = quantityAt(txs, s, dates);
    const rate = fx[txs.find((t) => t.symbol === s)!.currency] ?? 1;
    // Sans historique de cours (source indisponible) : on garde le dernier prix saisi.
    const own = txs.filter((t) => t.symbol === s).sort((a, b) => b.tradeDate.localeCompare(a.tradeDate));
    let last = closes.size ? 0 : own[0]?.price ?? 0;
    dates.forEach((d, i) => { last = closes.get(d) ?? last; points[i].value += qty[i] * last * rate; });
  });
  const chron = [...txs].sort((a, b) => a.tradeDate.localeCompare(b.tradeDate));
  dates.forEach((d, i) => {
    points[i].invested = positionsFrom(chron.filter((t) => t.tradeDate <= d)).reduce((s, p) => s + p.invested * (fx[p.currency] ?? 1), 0);
  });
  const firstHeld = points.findIndex((p) => p.value > 0);
  const series = firstHeld < 0 ? [] : points.slice(firstHeld);
  const monthAgo = series.length > 22 ? series[series.length - 22].value : null;

  return {
    base, rows, total, cost, day, divs, realized, sectors, series, positions, currencies,
    month: monthAgo ? total / monthAgo - 1 : null,
  };
}
