import "server-only";
import type { Transaction } from "@/db/schema";
import { BASE_CURRENCY, market } from "./market";
import type { Bar, Quote } from "./market/types";
import { positionsFrom, quantityAt } from "./portfolio";

export type Row = {
  symbol: string; name: string; sector: string; currency: string; quantity: number; avgCost: number;
  price: number; value: number; cost: number; gain: number; gainPct: number; day: number; dividends: number; spark: number[]; logo?: string;
  /** Taux du jour vers la devise du portefeuille : cours et PRU s'affichent en euros, la saisie reste dans la devise de cotation. */
  rate: number;
};

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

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
      gainPct: price / p.avgCost - 1, day: q && isFinite(q.changePct) ? q.changePct : 0, dividends: p.quantity * dps * rate, rate, spark, logo: profiles[i]?.logo ?? market.logo(p.symbol),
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

  const { curves, perfs } = periodPerfs(rows, histOf, total, from, today);

  return {
    curves, perfs,
    holdings: hold,
    base, fx: fx as Record<string, number>, rows, total, cost, day, divs, realized, sectors, series, positions, currencies,
    month: monthAgo ? total / monthAgo - 1 : null,
  };
}

export type MyPosition = {
  currency: string; quantity: number; avgCost: number; price: number; cost: number; value: number;
  day: number; dayPct: number; gain: number; gainPct: number; realized: number; weight: number | null;
};

/** Position du client sur une valeur (toutes ses transactions), en euros au taux du jour, et son poids dans tout le portefeuille. */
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
  // Taux introuvable : la position garde la devise de cotation.
  const r = fx[p.currency], ok = Number.isFinite(r), k = ok ? r : 1;
  return {
    currency: ok ? BASE_CURRENCY : p.currency, quantity: p.quantity, avgCost: p.avgCost * k, price: price * k, cost: cost * k, value: value * k,
    day: (k * value * dayPct) / (1 + dayPct), dayPct, gain: (value - cost) * k, gainPct: price / p.avgCost - 1, realized: p.realized * k,
    weight: isFinite(total) && total > 0 && isFinite(mine) ? mine / total : null,
  };
}

type PRow = { symbol: string; price: number; day: number };
/**
 * Performances par période (Hugo 20/12) : moyenne simple des performances de chaque action détenue
 * (cours d'aujourd'hui contre la clôture d'avant le début de la période), sans pondération ni effet des achats.
 * Courbes exprimées en valeur : la valeur d'aujourd'hui au dernier point, le reste à l'échelle de la moyenne.
 */
export function periodPerfs(rows: PRow[], histOf: Record<string, Bar[]>, total: number, from: string, today: string) {
  const valid = rows.filter((r) => Number.isFinite(r.price) && r.price > 0);
  const dayAvg = valid.length ? valid.reduce((s2, r) => s2 + r.day, 0) / valid.length : null;
  const perStart: Record<string, string> = {
    "1w": iso(Date.now() - 7 * 864e5), "1m": iso(Date.now() - 31 * 864e5), ytd: `${new Date().getFullYear()}-01-01`, "1y": iso(Date.now() - 365 * 864e5), all: from,
  };
  const curves: Record<string, { time: string; value: number }[]> = {};
  const perfs: Record<string, number | null> = { "1d": dayAvg };
  for (const [per, start] of Object.entries(perStart)) {
    const series2 = valid.map((r) => {
      const h = (histOf[r.symbol] ?? []).filter((b) => b.close > 0);
      // base = dernière clôture avant le début de la période (ou la première si l'action est plus récente)
      const base0 = [...h].reverse().find((b) => b.time < start) ?? h.find((b) => b.time >= start);
      return { r, h, base0: base0?.close ?? r.price, after: h.filter((b) => b.time >= start) };
    });
    const dates2 = [...new Set(series2.flatMap((x) => x.after.map((b) => b.time)))].sort();
    const lastOf = series2.map((x) => x.base0);
    const idx = series2.map((x) => new Map(x.after.map((b) => [b.time, b.close])));
    const pts: { time: string; value: number }[] = [{ time: start || dates2[0] || today, value: 1 }];
    for (const d of dates2) {
      if (d >= today) continue;
      let sum = 0;
      series2.forEach((x, k) => { lastOf[k] = idx[k].get(d) ?? lastOf[k]; sum += lastOf[k] / x.base0; });
      pts.push({ time: d, value: series2.length ? sum / series2.length : 1 });
    }
    const end = series2.length ? series2.reduce((s2, x) => s2 + x.r.price / x.base0, 0) / series2.length : null;
    if (end != null) pts.push({ time: today, value: end });
    perfs[per] = end != null ? end - 1 : null;
    // Courbe exprimée en valeur : la valeur d'aujourd'hui au dernier point, le reste à l'échelle de la moyenne.
    const step = Math.max(1, Math.ceil(pts.length / 150));
    curves[per] = end ? pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((pt) => ({ time: pt.time, value: Math.round((total * pt.value) / end * 100) / 100 })) : [];
  }
  if (dayAvg != null && total) curves["1d"] = [{ time: "veille", value: Math.round((total / (1 + dayAvg)) * 100) / 100 }, { time: today, value: total }];

  return { curves, perfs };
}
