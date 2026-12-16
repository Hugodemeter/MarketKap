import "server-only";
import type { AnnualFinancials, Bar, MarketProvider, NewsItem, Profile, Quote, SearchHit } from "./types";

/** Financial Modeling Prep, API « stable ». Doc : https://site.financialmodelingprep.com/developer/docs */
const BASE = "https://financialmodelingprep.com/stable";

type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : Number(v) || 0);
const str = (v: unknown) => (typeof v === "string" ? v : "");

async function get<T = Row[]>(path: string, params: Record<string, string | number>, revalidate: number): Promise<T> {
  const key = process.env.FMP_API_KEY;
  if (!key) throw new Error("FMP_API_KEY manquante");
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), apikey: key });
  const res = await fetch(`${BASE}/${path}?${qs}`, { next: { revalidate } });
  if (!res.ok) throw new Error(`FMP ${path} : HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

const MIN = 60, HOUR = 3600, DAY = 86400;

/** Valeurs mises en avant sur la page « Actions ». */
const FEATURED = ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "MC.PA", "OR.PA", "AI.PA", "TTE.PA", "SU.PA", "ASML", "NOVO-B.CO", "V", "COST"];

export const fmpProvider: MarketProvider = {
  id: "fmp",
  logo(symbol) {
    return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol)}.png`;
  },
  async search(query) {
    const q = query.trim();
    if (!q) return [];
    const [bySym, byName] = await Promise.all([
      get("search-symbol", { query: q, limit: 8 }, DAY).catch(() => [] as Row[]),
      get("search-name", { query: q, limit: 8 }, DAY).catch(() => [] as Row[]),
    ]);
    const seen = new Set<string>();
    const out: SearchHit[] = [];
    for (const r of [...bySym, ...byName]) {
      const symbol = str(r.symbol);
      if (!symbol || seen.has(symbol)) continue;
      seen.add(symbol);
      out.push({ symbol, name: str(r.name), exchange: str(r.exchange), currency: str(r.currency) });
    }
    return out.slice(0, 10);
  },
  async featured() {
    return FEATURED;
  },
  async universe() {
    return FEATURED;
  },
  async news(symbol) {
    const rows = await get("news/stock", { symbols: symbol, limit: 20 }, HOUR).catch(() => [] as Row[]);
    return rows.map((r): NewsItem => ({ title: str(r.title), date: str(r.publishedDate).slice(0, 10), summary: str(r.text), url: str(r.url) || undefined, source: str(r.site) || str(r.publisher) || undefined }));
  },
  async profile(symbol) {
    const [r] = await get("profile", { symbol }, DAY);
    if (!r) return null;
    return {
      symbol: str(r.symbol), name: str(r.companyName), exchange: str(r.exchange), currency: str(r.currency) || "USD",
      sector: str(r.sector), industry: str(r.industry), country: str(r.country), description: str(r.description),
      website: str(r.website) || undefined, logo: str(r.image) || undefined,
    } satisfies Profile;
  },
  async quotes(symbols) {
    if (!symbols.length) return [];
    // Le profil porte la devise, absente du flux de cotation.
    const rows = await Promise.all(symbols.map((s) => Promise.all([get("quote", { symbol: s }, MIN).catch(() => []), fmpProvider.profile(s).catch(() => null)])));
    return rows.flatMap(([[q], p]) =>
      q
        ? [{
            symbol: str(q.symbol), name: str(q.name), price: num(q.price), change: num(q.change), changePct: num(q.changePercentage) / 100,
            marketCap: num(q.marketCap), yearHigh: num(q.yearHigh), yearLow: num(q.yearLow), currency: p?.currency || "USD",
          } satisfies Quote]
        : [],
    );
  },
  async history(symbol, years = 5) {
    const from = new Date();
    from.setFullYear(from.getFullYear() - years);
    const rows = await get("historical-price-eod/full", { symbol, from: from.toISOString().slice(0, 10) }, HOUR);
    return rows
      .map((r): Bar => ({ time: str(r.date), open: num(r.open), high: num(r.high), low: num(r.low), close: num(r.close), volume: num(r.volume) }))
      .sort((a, b) => a.time.localeCompare(b.time));
  },
  async financials(symbol, period = "annual") {
    const p = { symbol, period: period === "quarter" ? "quarter" : "annual", limit: period === "quarter" ? 16 : 15 };
    const [inc, bal, cf] = await Promise.all([get("income-statement", p, DAY), get("balance-sheet-statement", p, DAY), get("cash-flow-statement", p, DAY)]);
    const key = (r: Row) => (period === "quarter" ? str(r.date) : str(r.fiscalYear) || str(r.date).slice(0, 4));
    const by = (rows: Row[]) => new Map(rows.map((r) => [key(r), r]));
    const B = by(bal), C = by(cf);
    return inc
      .map((i): AnnualFinancials => {
        const k = key(i), y = str(i.fiscalYear) || str(i.date).slice(0, 4);
        const b = B.get(k) ?? {}, c = C.get(k) ?? {};
        const ocf = num(c.operatingCashFlow), capex = num(c.capitalExpenditure);
        return {
          year: Number(y), label: period === "quarter" ? `${str(i.period).replace("Q", "T")} ${y}` : undefined, revenue: num(i.revenue), grossProfit: num(i.grossProfit), operatingIncome: num(i.operatingIncome),
          netIncome: num(i.netIncome), eps: num(i.epsDiluted) || num(i.eps), sharesOut: num(i.weightedAverageShsOutDil) || num(i.weightedAverageShsOut),
          operatingCashFlow: ocf, capex, freeCashFlow: num(c.freeCashFlow) || ocf + capex,
          dividendsPaid: Math.abs(num(c.commonDividendsPaid) || num(c.netDividendsPaid) || num(c.dividendsPaid)),
          buybacks: Math.abs(num(c.commonStockRepurchased)),
          cash: num(b.cashAndShortTermInvestments) || num(b.cashAndCashEquivalents), totalDebt: num(b.totalDebt), totalEquity: num(b.totalStockholdersEquity),
        };
      })
      .filter((f) => f.year > 0)
      .reverse(); // FMP renvoie du plus récent au plus ancien
  },
  async fx(from, to) {
    if (from === to) return 1;
    const [r] = await get("quote", { symbol: `${from}${to}` }, HOUR);
    if (r && num(r.price)) return num(r.price);
    const [inv] = await get("quote", { symbol: `${to}${from}` }, HOUR);
    if (inv && num(inv.price)) return 1 / num(inv.price);
    throw new Error(`Taux ${from}/${to} introuvable`);
  },
};
