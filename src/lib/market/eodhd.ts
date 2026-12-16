import "server-only";
import type { AnnualFinancials, Bar, MarketProvider, NewsItem, Profile, Quote, SearchHit } from "./types";

/**
 * EODHD : meilleure couverture des Bourses européennes.
 * Symboles au format TICKER.PLACE : MC.PA (Paris), SAP.XETRA, ASML.AS, NESN.SW, AAPL.US…
 * Doc : https://eodhd.com/financial-apis/
 */
const BASE = "https://eodhd.com/api";

type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : Number(v) || 0);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Row => (v && typeof v === "object" ? (v as Row) : {});

async function get<T = unknown>(path: string, params: Record<string, string | number>, revalidate: number): Promise<T> {
  const key = process.env.EODHD_API_KEY;
  if (!key) throw new Error("EODHD_API_KEY manquante");
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_token: key, fmt: "json" });
  const res = await fetch(`${BASE}/${path}?${qs}`, { next: { revalidate } });
  if (!res.ok) throw new Error(`EODHD ${path} : HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

const MIN = 60, HOUR = 3600, DAY = 86400;
const enc = encodeURIComponent;

/** Valeurs mises en avant sur la page « Actions » : grandes capitalisations européennes. */
const FEATURED = ["MC.PA", "OR.PA", "RMS.PA", "TTE.PA", "AI.PA", "SU.PA", "SAN.PA", "ASML.AS", "SAP.XETRA", "SIE.XETRA", "NESN.SW", "NOVN.SW", "NOVO-B.CO", "ITX.MC", "ULVR.LSE"];

/** Univers de l'Explorer : grandes et moyennes valeurs européennes (à ajuster selon la stratégie). */
const UNIVERSE = [
  ...FEATURED,
  "DSY.PA", "CAP.PA", "SAF.PA", "DG.PA", "EL.PA", "KER.PA", "BN.PA", "RI.PA", "STMPA.PA", "SOI.PA", "TEP.PA", "VIRP.PA", "ERF.PA",
  "ADYEN.AS", "BESI.AS", "WKL.AS", "PRX.AS", "IFX.XETRA", "RHM.XETRA", "MUV2.XETRA", "DB1.XETRA", "SY1.XETRA", "LONN.SW",
  "SIKA.SW", "PGHN.SW", "DSV.CO", "ATCO-A.ST", "EVO.ST", "HEXA-B.ST", "REL.LSE", "LSEG.LSE", "EXPN.LSE", "RACE.MI", "MONC.MI",
  // Moyennes valeurs, cœur de la méthode
  "LSS.PA", "TRI.PA", "ELIS.PA", "IPS.PA", "WAVE.PA", "EXA.PA", "VU.PA", "NEX.PA", "SPIE.PA", "DIM.PA", "ATE.PA", "SOP.PA", "ITP.PA", "GTT.PA", "VLA.PA",
  "NEM.XETRA", "HAG.XETRA", "EVD.XETRA", "AIXA.XETRA", "ASM.AS", "IMCD.AS", "REY.MI", "AMP.MI", "BC.MI", "NIBE-B.ST", "SECT-B.ST", "LAGR-B.ST", "INDT.ST", "MELE.BR",
];

const fundamentals = (symbol: string) => get<Row>(`fundamentals/${enc(symbol)}`, {}, DAY);
/** Les tableaux annuels EODHD sont des objets indexés par date. */
const yearly = (section: unknown) => Object.values(obj(obj(section).yearly)).map(obj);
const yearOf = (r: Row) => Number(str(r.date).slice(0, 4));

export const eodhdProvider: MarketProvider = {
  id: "eodhd",
  async search(query) {
    const q = query.trim();
    if (!q) return [];
    const rows = await get<Row[]>(`search/${enc(q)}`, { limit: 15, type: "stock" }, DAY).catch(() => []);
    return rows.map((r): SearchHit => ({
      symbol: `${str(r.Code)}.${str(r.Exchange)}`, name: str(r.Name), exchange: str(r.Exchange), currency: str(r.Currency),
    }));
  },
  logo(symbol) {
    const [code, ex] = symbol.split(".");
    return ex ? `https://eodhd.com/img/logos/${ex}/${code}.png` : undefined;
  },
  async featured() {
    return FEATURED;
  },
  async universe() {
    return [...new Set(UNIVERSE)];
  },
  async news(symbol) {
    const rows = await get<Row[]>("news", { s: symbol, limit: 20 }, HOUR).catch(() => []);
    return rows.map((r): NewsItem => ({ title: str(r.title), date: str(r.date).slice(0, 10), summary: str(r.content).slice(0, 400), url: str(r.link) || undefined }));
  },
  async profile(symbol) {
    const f = await fundamentals(symbol).catch(() => null);
    const g = obj(f?.General);
    if (!f || !str(g.Name)) return null;
    const logo = str(g.LogoURL);
    return {
      symbol, name: str(g.Name), exchange: str(g.Exchange), currency: str(g.CurrencyCode) || "EUR",
      sector: str(g.Sector), industry: str(g.Industry), country: str(g.CountryName), description: str(g.Description),
      website: str(g.WebURL) || undefined, logo: logo ? (logo.startsWith("http") ? logo : `https://eodhd.com${logo}`) : undefined,
    } satisfies Profile;
  },
  async quotes(symbols) {
    if (!symbols.length) return [];
    const rows = await Promise.all(
      symbols.map(async (s) => {
        const [q, f] = await Promise.all([get<Row>(`real-time/${enc(s)}`, {}, MIN).catch(() => null), fundamentals(s).catch(() => null)]);
        if (!q || !num(q.close ?? q.previousClose)) return null;
        const g = obj(f?.General), h = obj(f?.Highlights), t = obj(f?.Technicals);
        const price = num(q.close) || num(q.previousClose);
        return {
          symbol: s, name: str(g.Name) || s, price, change: num(q.change), changePct: num(q.change_p) / 100,
          marketCap: num(h.MarketCapitalization), yearHigh: num(t["52WeekHigh"]), yearLow: num(t["52WeekLow"]),
          currency: str(g.CurrencyCode) || "EUR",
        } satisfies Quote;
      }),
    );
    return rows.filter((q): q is Quote => q !== null);
  },
  async history(symbol, years = 5) {
    const from = new Date();
    from.setFullYear(from.getFullYear() - years);
    const rows = await get<Row[]>(`eod/${enc(symbol)}`, { from: from.toISOString().slice(0, 10) }, HOUR);
    return rows
      .map((r): Bar => ({ time: str(r.date), open: num(r.open), high: num(r.high), low: num(r.low), close: num(r.close), volume: num(r.volume) }))
      .sort((a, b) => a.time.localeCompare(b.time));
  },
  async financials(symbol) {
    const f = await fundamentals(symbol);
    const fin = obj(f.Financials);
    const by = (rows: Row[]) => new Map(rows.map((r) => [yearOf(r), r]));
    const B = by(yearly(fin.Balance_Sheet)), C = by(yearly(fin.Cash_Flow));
    const eps = new Map(Object.values(obj(obj(f.Earnings).Annual)).map(obj).map((e) => [yearOf(e), num(e.epsActual)]));
    return yearly(fin.Income_Statement)
      .map((i): AnnualFinancials => {
        const y = yearOf(i);
        const b = B.get(y) ?? {}, c = C.get(y) ?? {};
        const ocf = num(c.totalCashFromOperatingActivities);
        const capex = -Math.abs(num(c.capitalExpenditures));
        const sharesOut = num(b.commonStockSharesOutstanding) || num(obj(f.SharesStats).SharesOutstanding);
        const netIncome = num(i.netIncome);
        return {
          year: y, revenue: num(i.totalRevenue), grossProfit: num(i.grossProfit), operatingIncome: num(i.operatingIncome),
          netIncome, eps: eps.get(y) || (sharesOut ? netIncome / sharesOut : 0), sharesOut,
          operatingCashFlow: ocf, capex, freeCashFlow: num(c.freeCashFlow) || ocf + capex,
          dividendsPaid: Math.abs(num(c.dividendsPaid)),
          buybacks: Math.abs(Math.min(0, num(c.salePurchaseOfStock))),
          cash: num(b.cashAndShortTermInvestments) || num(b.cash), totalDebt: num(b.shortLongTermDebtTotal) || num(b.longTermDebtTotal) + num(b.shortTermDebt),
          totalEquity: num(b.totalStockholderEquity),
        };
      })
      .filter((x) => x.year > 0 && x.revenue > 0)
      .sort((a, b) => a.year - b.year)
      .slice(-15);
  },
  async fx(from, to) {
    if (from === to) return 1;
    // EODHD cote les pence (GBX) des actions de Londres : 100 GBX = 1 GBP.
    if (from === "GBX") return (await eodhdProvider.fx("GBP", to)) / 100;
    if (to === "GBX") return (await eodhdProvider.fx(from, "GBP")) * 100;
    const q = await get<Row>(`real-time/${from}${to}.FOREX`, {}, HOUR).catch(() => null);
    if (q && num(q.close)) return num(q.close);
    const inv = await get<Row>(`real-time/${to}${from}.FOREX`, {}, HOUR).catch(() => null);
    if (inv && num(inv.close)) return 1 / num(inv.close);
    throw new Error(`Taux ${from}/${to} introuvable`);
  },
};
