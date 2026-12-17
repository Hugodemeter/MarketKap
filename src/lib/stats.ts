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
    Promise.all(symbols.map((s) => market.history(s, 10).catch(() => [] as Bar[]))),
  ]);
  const fx = Object.fromEntries(fxList);
  const qOf = Object.fromEntries(quotes.map((q) => [q.symbol, q]));
  const histOf = Object.fromEntries(symbols.map((s, i) => [s, hists[i]]));
  const yearAgo = new Date(Date.now() - 366 * 864e5).toISOString().slice(0, 10);

  const rows: Row[] = open.map((p, i) => {
    const q = qOf[p.symbol], rate = fx[p.currency] ?? NaN;
    const last = txs.filter((t) => t.symbol === p.symbol).sort((a, b) => b.tradeDate.localeCompare(a.tradeDate) || +b.createdAt - +a.createdAt)[0];
    const price = q && isFinite(q.price) ? q.price : last?.price ?? NaN, value = p.quantity * price * rate, cost = p.invested * rate;
    const f = fins[i].at(-1);
    const dps = f ? f.dividendsPaid / f.sharesOut : 0;
    const h = histOf[p.symbol] ?? [];
    const spark = h.filter((b) => b.time >= yearAgo).filter((_, k) => k % 5 === 0 || k === h.length - 1).slice(-52).map((b) => b.close);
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
  const dates = [...new Set(hists.flat().map((b) => b.time).filter((t) => t >= yearAgo))].sort();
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

  // Valeur des positions actuelles dans le passé (quantités d'aujourd'hui × cours de chaque jour), jusqu'à 10 ans.
  const allDates = [...new Set(rows.flatMap((r) => (histOf[r.symbol] ?? []).map((b) => b.time)))].sort();
  const holdings = allDates.map((t) => ({ time: t, value: 0 }));
  for (const r of rows) {
    const h = histOf[r.symbol] ?? [], rate = fx[r.currency] ?? 1;
    const m = new Map(h.map((b) => [b.time, b.close]));
    let last = h.length ? NaN : r.price;
    holdings.forEach((pt) => { last = m.get(pt.time) ?? last; if (Number.isFinite(last)) pt.value += r.quantity * last * rate; });
  }
  // Ne garde que les dates où toutes les lignes ont déjà un cours (évite une marche à l'introduction en Bourse d'une ligne).
  const starts = rows.map((r) => histOf[r.symbol]?.[0]?.time).filter(Boolean) as string[];
  const from = starts.length ? starts.sort().at(-1)! : "";
  const hold = holdings.filter((pt) => pt.time >= from);
  const today = new Date().toISOString().slice(0, 10);
  if (total) { if (hold.at(-1)?.time === today) hold[hold.length - 1].value = total; else hold.push({ time: today, value: total }); }

  return {
    holdings: hold,
    base, rows, total, cost, day, divs, realized, sectors, series, positions, currencies,
    month: monthAgo ? total / monthAgo - 1 : null,
  };
}

export type MyPosition = {
  currency: string; quantity: number; avgCost: number; price: number; cost: number; value: number;
  day: number; dayPct: number; gain: number; gainPct: number; realized: number; weight: number | null;
};

/** Position du client sur une valeur (toutes ses transactions), en devise de la valeur, et son poids dans tout le portefeuille. */
export async function positionOf(txs: Transaction[], symbol: string, quote: Quote | null): Promise<MyPosition | null> {
  const positions = positionsFrom(txs);
  const p = positions.find((x) => x.symbol === symbol);
  if (!p || p.quantity <= 0) return null;
  const open = positions.filter((x) => x.quantity > 0);
  const currencies = [...new Set(open.map((x) => x.currency))];
  const [quotes, fxList] = await Promise.all([
    market.quotes(open.filter((x) => x.symbol !== symbol).map((x) => x.symbol)).catch(() => [] as Quote[]),
    Promise.all(currencies.map(async (c) => [c, await market.fx(c, BASE_CURRENCY).catch(() => NaN)] as const)),
  ]);
  const fx = Object.fromEntries(fxList);
  const qOf = Object.fromEntries([...quotes, ...(quote ? [quote] : [])].map((q) => [q.symbol, q]));
  const lastPrice = (s: string) => {
    const q = qOf[s];
    if (q && isFinite(q.price)) return q.price;
    return txs.filter((t) => t.symbol === s).sort((a, b) => b.tradeDate.localeCompare(a.tradeDate) || +b.createdAt - +a.createdAt)[0]?.price ?? NaN;
  };
  const price = lastPrice(symbol);
  const value = p.quantity * price, cost = p.invested;
  const dayPct = quote && isFinite(quote.changePct) ? quote.changePct : 0;
  const total = open.reduce((s, x) => s + x.quantity * lastPrice(x.symbol) * (fx[x.currency] ?? NaN), 0);
  const mine = value * (fx[p.currency] ?? NaN);
  return {
    currency: p.currency, quantity: p.quantity, avgCost: p.avgCost, price, cost, value,
    day: (value * dayPct) / (1 + dayPct), dayPct, gain: value - cost, gainPct: price / p.avgCost - 1, realized: p.realized,
    weight: isFinite(total) && total > 0 && isFinite(mine) ? mine / total : null,
  };
}
