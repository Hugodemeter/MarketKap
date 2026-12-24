import "server-only";
import raw from "@/data/catalog.json";
import { demoProvider } from "./demo";
import { cikOf, secData } from "./sec";
import { yahooKeyStats, yahooNews } from "./yahoo";
import { yahooFundamentals, yahooShares } from "./yfund";
import { adjustSplits, lastColumn, ttmFrom, type Split } from "./statements";
import { finnhubStats } from "./finnhub";
import { SCREEN_UNIVERSE } from "@/lib/discover";
import { ACTIVITE, PAYS, shortName } from "./labels";
import type { Bar, MarketProvider, NewsItem, Profile, Quote, SearchHit } from "./types";

/**
 * Référentiel d'environ 58 000 titres réels, sans clé API : près de 40 000 actions cotées en Europe, en Amérique,
 * en Asie (Japon, Chine, Hong Kong, Corée, Taïwan, Inde, Asie du Sud-Est), en Océanie et au Moyen-Orient, et les ETF
 * cotés aux États-Unis et sur les grandes places européennes.
 * Source du référentiel : FinanceDatabase (licence MIT), filtré sur les titres actifs et complété par
 * scripts/catalogue.py ; liste MSCI World d'après les positions publiées de l'ETF iShares MSCI World (URTH).
 * Cours : API publique de graphiques Yahoo Finance, sans clé, en attendant un fournisseur sous licence
 * (EODHD). Si le cours ne répond pas, l'app demande le prix à la saisie.
 * Les symboles suivent le format EODHD (MC.PA, SAP.XETRA, VOD.LSE, AAPL.US) pour passer à EODHD sans migration.
 */

// [symbole, nom, place, devise, secteur (« ETF » pour un fonds), industrie (catégorie pour un ETF), pays (gérant pour un ETF),
//  taille (5 = méga … 1 = micro), site, CIK SEC, membre du S&P 500, membre du MSCI World]
type Entry = [string, string, string, string, string, string, string, number, string, number, number, number];
const ROWS = raw as unknown as Entry[];
/** Descriptions (en anglais) à part : 15 Mo, chargés seulement par la fiche d'une entreprise. */
const describe = async (symbol: string) => ((await import("@/data/descriptions.json")).default as Record<string, string>)[symbol] ?? "";
const BY_SYM = new Map(ROWS.map((r) => [r[0], r]));
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 .&-]/g, " ").replace(/\s+/g, " ").trim();
/** Noms d'usage qui ne figurent pas dans la raison sociale. */
const ALIASES: Record<string, string> = {
  "GOOGL.US": "google", "GOOG.US": "google", "META.US": "facebook instagram whatsapp", "MC.PA": "louis vuitton dior", "RMS.PA": "hermes",
  "TTE.PA": "total", "OR.PA": "loreal", "BRK-B.US": "berkshire buffett", "KO.US": "coca cola coke", "PG.US": "procter gamble",
  "AI.PA": "air liquide", "SU.PA": "schneider", "SAN.PA": "sanofi", "CDI.PA": "dior", "KER.PA": "gucci", "UBER.US": "uber", "RACE.MI": "ferrari",
};
const INDEX = ROWS.map((r) => ({ r, t: norm(r[0].split(".")[0]), n: norm(r[1] + (ALIASES[r[0]] ? " " + ALIASES[r[0]] : "")) }));

/** Taille du référentiel, affichée dans l'interface. */
export const CATALOG_SIZE = ROWS.length;
export const ETF_COUNT = ROWS.filter((r) => r[4] === "ETF").length;
export const MSCI_WORLD_COUNT = ROWS.filter((r) => r[11]).length;
export const sectorOf = (symbol: string) => BY_SYM.get(symbol)?.[4];
export const nameOf = (symbol: string) => BY_SYM.get(symbol)?.[1];
export const isEtf = (symbol: string) => BY_SYM.get(symbol)?.[4] === "ETF";
/** CIK SEC : celui du référentiel (S&P 500), sinon la liste publique de la SEC pour toute action américaine. */
const cik = async (r: Entry) => r[9] || (r[4] !== "ETF" ? await cikOf(r[0]).catch(() => 0) : 0);

/** MC.PA → MC.PA ; SAP.XETRA → SAP.DE ; VOD.LSE → VOD.L ; AAPL.US → AAPL ; 7203.TSE → 7203.T ; CBA.AU → CBA.AX ; D05.SG → D05.SI ; 005930.KO → 005930.KS ; 600519.SHG → 600519.SS. */
const YAHOO_SUFFIX: Record<string, string> = { XETRA: "DE", LSE: "L", US: "", FX: "", TSE: "T", AU: "AX", SG: "SI", WAR: "WA", KO: "KS", SHG: "SS", SHE: "SZ", NSE: "NS", BSE: "BO", KLSE: "KL", BUD: "BD", JSE: "JO" };
export function yahoo(symbol: string) {
  const i = symbol.lastIndexOf(".");
  const code = symbol.slice(0, i), ex = symbol.slice(i + 1);
  const suf = ex in YAHOO_SUFFIX ? YAHOO_SUFFIX[ex] : ex;
  return suf ? `${code}.${suf}` : code;
}

type Chart = { meta: Record<string, number | string | undefined>; bars: Bar[]; divisor: number };
/** Cours en pence, cents ou agorot : à diviser par 100. */
const subunit = (currency: unknown) => (["GBp", "GBX", "ZAc", "ILA"].includes(String(currency)) ? 100 : 1);
async function chart(symbol: string, range: string, interval: string, revalidate: number): Promise<Chart | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo(symbol))}?range=${range}&interval=${interval}&includePrePost=false`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketKap/1.0)", Accept: "application/json" }, next: { revalidate }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const j = await res.json();
    const r = j?.chart?.result?.[0];
    if (!r?.meta) return null;
    const divisor = subunit(r.meta.currency);
    const q = r.indicators?.quote?.[0] ?? {};
    const ts: number[] = r.timestamp ?? [];
    const bars: Bar[] = [];
    ts.forEach((t, i) => {
      const c = q.close?.[i];
      if (c == null) return;
      const d = new Date(t * 1000);
      const o = q.open?.[i] ?? c, h = q.high?.[i] ?? c, l = q.low?.[i] ?? c;
      bars.push({ time: d.toISOString().slice(0, 10), open: o / divisor, high: h / divisor, low: l / divisor, close: c / divisor, volume: q.volume?.[i] ?? 0 });
    });
    // Dates strictement croissantes et uniques (la barre du jour peut doubler la dernière clôture).
    const uniq = new Map<string, Bar>();
    for (const b of bars) if ([b.open, b.high, b.low, b.close].every(Number.isFinite)) uniq.set(b.time, b);
    return { meta: r.meta, bars: [...uniq.values()].sort((x, y) => x.time.localeCompare(y.time)), divisor };
  } catch {
    return null;
  }
}

/** Devise réelle du cours, en unité entière (GBp → GBP) ; elle diffère parfois de celle du référentiel (lignes en dollars à Londres). */
const CENTS: Record<string, string> = { GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ILA: "ILS" };
const quoted = (meta: Chart["meta"], r: Entry) => { const x = String(meta.currency ?? ""); return CENTS[x] ?? (/^[A-Z]{3}$/.test(x) ? x : r[3]); };

/** Divisions d'actions passées (même source publique que les cours) ; liste vide si elle ne répond pas. */
async function splitsOf(symbol: string): Promise<Split[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo(symbol))}?range=max&interval=1mo&events=split`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketKap/1.0)", Accept: "application/json" }, next: { revalidate: 86400 }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const ev = (await res.json())?.chart?.result?.[0]?.events?.splits ?? {};
    return Object.values(ev as Record<string, { date: number; numerator: number; denominator: number }>).map((s) => ({ date: new Date(s.date * 1000).toISOString().slice(0, 10), ratio: s.numerator / s.denominator }));
  } catch {
    return [];
  }
}

const isDemo = (s: string) => !s.includes(".");

const GENERIC = new Set(["societe", "compagnie", "groupe", "group", "the", "air", "bank", "banco", "banca", "general", "deutsche", "royal", "united", "american", "first", "national", "international", "credit", "standard"]);
const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Nom d'usage pour la recherche d'actualités : « LVMH Moët Hennessy - Louis Vuitton, Societe Europeenne » → « LVMH ». */
function brand(name: string) {
  const base = name.split(/,| - /)[0].replace(/^the\s+/i, "").replace(/\b(inc|corp|corporation|co|company|ltd|limited|plc|s\.?a\.?|se|n\.?v\.?|ag|s\.?p\.?a\.?|a\/s|asa|ab|oyj|holdings?|class [a-z])\.?(?=\s|$)/gi, "").replace(/\s+/g, " ").trim();
  const w = base.split(" ");
  if (w.length === 1) return base;
  const first = w[0];
  return (first.length >= 4 || /^[A-Z0-9&]{2,}$/.test(first)) && !GENERIC.has(fold(first)) ? first : w.slice(0, 2).join(" ");
}
const unxml = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

/** Dernières actualités via le flux RSS public de Google Actualités (en français, 30 derniers jours). */
async function googleNews(name: string, country: string): Promise<NewsItem[]> {
  const term = brand(name);
  const q = `"${term}" when:30d`;
  const fr = !/united states|états-unis/i.test(country);
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + (fr ? "" : " bourse OR action OR résultats"))}&hl=fr&gl=FR&ceid=FR:fr`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketKap/1.0)" }, next: { revalidate: 1800 }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
      const tag = (t: string) => unxml(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(m[1])?.[1] ?? "");
      const source = tag("source");
      let title = tag("title");
      if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
      const d = new Date(tag("pubDate"));
      return { title, url: tag("link") || undefined, source: source || undefined, summary: "", date: isNaN(+d) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10), t: +d || 0 };
    });
    const key = fold(term);
    const junk = /warrant|optionsschein|turbo|zertifikat|straddle|strangle|\bcall\b|\bput\b|\boptions?\b|futures?|mini-future|knock|bonus cap|discount|leverage|levier|\(\d+\)|\(\S+\.\S+\)|cours de l'action|stock price|share price|quote|profil/i;
    return items.filter((n) => fold(n.title).includes(key) && !junk.test(n.title)).sort((a, b) => b.t - a.t).slice(0, 12).map(({ t: _t, ...n }) => n);
  } catch {
    return [];
  }
}

function hit(r: Entry): SearchHit {
  return { symbol: r[0], name: r[1], exchange: r[4] === "ETF" ? `ETF · ${r[2]}` : r[2], currency: r[3] };
}

/** Cours introuvable : la fiche reste consultable et le prix se saisit à la main. */
function noQuote(r: Entry): Quote {
  return { symbol: r[0], name: r[1], price: NaN, change: NaN, changePct: NaN, marketCap: NaN, yearHigh: NaN, yearLow: NaN, currency: r[3] };
}

async function realQuote(r: Entry): Promise<Quote> {
  const [c, sec, ysh] = await Promise.all([
    chart(r[0], "1y", "1d", 900), r[9] ? secData(r[9]) : null,
    !r[9] && r[4] !== "ETF" ? yahooShares(yahoo(r[0])).catch(() => null) : null,
  ]);
  if (!c) return noQuote(r);
  const m = c.meta, d = c.divisor;
  const price = Number(m.regularMarketPrice) / d;
  const closes = c.bars.map((b) => b.close);
  const pc = prevClose(c.bars.map((b) => [b.time, b.close] as [string, number]), Number(m.regularMarketTime));
  const prev = pc > 0 ? pc : closes.length > 1 ? closes[closes.length - 2] : NaN;
  if (!isFinite(price)) return noQuote(r);
  // capitalisation = cours × actions en circulation (SEC, sinon dernier nombre publié chez Yahoo)
  return {
    symbol: r[0], name: r[1], price, change: price - prev, changePct: prev ? price / prev - 1 : 0, marketCap: sec?.shares ? sec.shares * price : ysh ? ysh * price : NaN,
    yearHigh: Number(m.fiftyTwoWeekHigh) / d || Math.max(...closes), yearLow: Number(m.fiftyTwoWeekLow) / d || Math.min(...closes),
    currency: quoted(c.meta, r),
  };
}

export const catalogProvider: MarketProvider = {
  id: "catalog",
  logo(symbol) {
    // Logos publics de FMP (sans clé), au format Yahoo : AAPL.png, MC.PA.png, SAP.DE.png
    return BY_SYM.has(symbol) ? `https://financialmodelingprep.com/image-stock/${encodeURIComponent(yahoo(symbol))}.png` : demoProvider.logo(symbol);
  },
  async search(query) {
    const q = norm(query);
    if (!q) return [];
    const scored: [number, Entry][] = [];
    const words = q.split(" ");
    for (const { r, t, n } of INDEX) {
      let s = 0;
      if (t === q) s = 100;
      else if (n === q) s = 95;
      else if (n.startsWith(q)) s = 80;
      else if (t.startsWith(q)) s = 70;
      else if (n.includes(" " + q)) s = 60;
      else if (n.includes(q)) s = 40;
      else if (words.length > 1 && words.every((w) => n.includes(w))) s = 35;
      if (!s) continue;
      // Europe d'abord, cotation d'origine (celle du MSCI World) avant les autres, puis la taille de l'entreprise ; à pertinence égale, l'action passe avant l'ETF, sauf les grands ETF connus (taille 5)
      scored.push([s + r[7] * 3 + (r[11] ? 2 : 0) + (PAYS[r[6]]?.region === "europe" && !r[0].endsWith(".US") ? 6 : 0) - (r[4] !== "ETF" ? 0 : r[7] === 5 ? -25 : 4), r]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.slice(0, 15).map(([, r]) => hit(r));
  },
  async featured() { return SCREEN_UNIVERSE.slice(0, 8); },
  async universe() { return SCREEN_UNIVERSE.filter((s) => BY_SYM.get(s)?.[10]); },
  async news(symbol) {
    if (isDemo(symbol)) return demoProvider.news(symbol);
    const r = BY_SYM.get(symbol);
    if (!r) return [];
    // Yahoo d'abord (source et vignette), Google Actualités en complément.
    const [y, g] = await Promise.all([yahooNews(yahoo(symbol)).catch(() => []), googleNews(r[1], r[6])]);
    if (y.length >= 4) return y;
    const seen = new Set(y.map((n) => n.title.toLowerCase()));
    return [...y, ...g.filter((n) => !seen.has(n.title.toLowerCase()))].slice(0, 12);
  },
  async keyStats(symbol) {
    if (isDemo(symbol)) return null;
    const r = BY_SYM.get(symbol);
    if (!r || r[4] === "ETF") return null;
    const c = await cik(r), sec = c ? await secData(c) : null;
    const d = sec ?? (await yahooFundamentals(yahoo(symbol), "quarter").then((y) => (y ? { quarters: y.fin } : null)));
    const rev = new Map((d?.quarters ?? []).map((q) => [q.label!, q.revenue]));
    const eps = new Map((d?.quarters ?? []).slice(-8).filter((q) => q.eps).map((q) => [q.label!, q.eps]));
    const [y, av] = await Promise.all([yahooKeyStats(yahoo(symbol), rev, eps).catch(() => null), finnhubStats(symbol).catch(() => null)]);
    if (y) return av ? { ...y, forwardPE: y.forwardPE ?? av.forwardPE, peg: y.peg ?? av.peg, targetPrice: y.targetPrice ?? av.targetPrice } : y;
    // Sans estimations (Yahoo refuse souvent les serveurs) : historique réel des comptes publiés.
    if (!d) return null;
    const earnings = d.quarters.slice(-8).map((q) => ({ period: q.label!, date: "", epsEst: null, epsAct: q.eps || null, revEst: null, revAct: q.revenue || null }));
    return { forwardPE: av?.forwardPE ?? null, peg: av?.peg ?? null, targetPrice: av?.targetPrice ?? null, analysts: null, earnings, employees: null };
  },
  async statements(symbol, period = "annual") {
    if (isDemo(symbol)) return null;
    const r = BY_SYM.get(symbol);
    if (!r || r[4] === "ETF") return null;
    const c = await cik(r), d = c ? await secData(c) : null;
    if (d) {
      const splits = await splitsOf(symbol), quarter = adjustSplits(d.st.quarter, splits), annual = adjustSplits(d.st.annual, splits);
      if (period !== "ttm") return period === "quarter" ? quarter : annual;
      // 12 mois glissants : 4 derniers trimestres SEC, sinon série « trailing » de Yahoo, sinon dernier exercice.
      const t = ttmFrom(quarter);
      const lastQ = quarter.ends?.at(-1) ?? "", lastA = annual.ends?.at(-1) ?? "";
      if (t && lastQ >= lastA) return t;
      const y = (await yahooFundamentals(yahoo(symbol), "ttm"))?.st;
      return y ?? lastColumn(annual);
    }
    const y = await yahooFundamentals(yahoo(symbol), period === "quarter" ? "quarter" : period === "ttm" ? "ttm" : "annual");
    if (y || period !== "ttm") return y?.st ?? null;
    const a = await yahooFundamentals(yahoo(symbol), "annual");
    return a ? lastColumn(a.st) : null;
  },
  async profile(symbol) {
    if (isDemo(symbol)) return demoProvider.profile(symbol);
    const r = BY_SYM.get(symbol);
    if (!r) return null;
    return { symbol: r[0], name: r[1], exchange: r[2], currency: r[3], sector: r[4], industry: r[5], country: r[6], description: await describe(symbol), website: r[8] || undefined, logo: catalogProvider.logo(symbol) } satisfies Profile;
  },
  async quotes(symbols) {
    const demo = symbols.filter(isDemo), real = symbols.filter((s) => !isDemo(s));
    const [a, b] = await Promise.all([
      demo.length ? demoProvider.quotes(demo) : [],
      Promise.all(real.map((s) => BY_SYM.get(s)).filter((r): r is Entry => !!r).map(realQuote)),
    ]);
    return [...a, ...b];
  },
  async history(symbol, years = 5) {
    if (isDemo(symbol)) return demoProvider.history(symbol, years);
    if (years > 10) {
      // Au-delà de 10 ans, Yahoo ne rend que des points mensuels : mensuel avant, journalier sur les 10 dernières années.
      const [d, m] = await Promise.all([chart(symbol, "10y", "1d", 3600), chart(symbol, "max", "1mo", 86400)]);
      const daily = d?.bars ?? [];
      const start = daily[0]?.time ?? "9999";
      return [...(m?.bars ?? []).filter((b) => b.time < start), ...daily];
    }
    const c = await chart(symbol, years > 5 ? "10y" : `${Math.max(1, Math.round(years))}y`, "1d", 3600);
    return c?.bars ?? [];
  },
  async financials(symbol, period = "annual") {
    if (period === "ttm") return [];
    if (isDemo(symbol)) return demoProvider.financials(symbol, period);
    const r = BY_SYM.get(symbol);
    if (!r || r[4] === "ETF") return [];
    const c = await cik(r), d = c ? await secData(c) : null;
    const sec = (period === "quarter" ? d?.quarters : d?.fin) ?? [];
    if (sec.length) return sec;
    // Hors S&P 500 (Europe, Asie, autres actions américaines) : comptes publiés via Yahoo.
    return (await yahooFundamentals(yahoo(symbol), period === "quarter" ? "quarter" : "annual"))?.fin ?? [];
  },
  async fx(from, to) {
    if (from === to) return 1;
    const c = await chart(`${from}${to}=X.FX`, "5d", "1d", 3600);
    const v = Number(c?.meta.regularMarketPrice);
    return isFinite(v) && v > 0 ? v : demoProvider.fx(from, to);
  },
};

/**
 * Clôture de la séance précédant la dernière cotation. Les barres journalières incluent en général la séance du jour :
 * on prend alors l'avant-dernière ; si la séance du jour n'a pas encore de barre, la dernière.
 */
function prevClose(bars: [string, number][], lastTime: number): number {
  const ok = bars.filter(([, c]) => Number.isFinite(c) && c > 0);
  if (!ok.length) return NaN;
  const today = Number.isFinite(lastTime) && lastTime > 0 ? new Date(lastTime * 1000).toISOString().slice(0, 10) : ok.at(-1)![0];
  const before = ok.filter(([d]) => d < today);
  return before.length ? before.at(-1)![1] : NaN;
}

export type LightQuote = { symbol: string; name: string; price: number; changePct: number; currency: string; logo?: string };

/** Cours et variation du jour, sans comptes (léger) : pour les listes de découverte. */
export async function lightQuotes(symbols: string[]): Promise<LightQuote[]> {
  const out = await Promise.all(symbols.map(async (s): Promise<LightQuote | null> => {
    if (isDemo(s)) {
      const [q] = await demoProvider.quotes([s]).catch(() => []);
      return q ? { symbol: s, name: q.name, price: q.price, changePct: q.changePct, currency: q.currency } : null;
    }
    const r = BY_SYM.get(s);
    const c = await chart(s, "5d", "1d", 300);
    const price = Number(c?.meta.regularMarketPrice) / (c?.divisor ?? 1);
    if (!r || !c || !Number.isFinite(price)) return null;
    // Variation du jour : dernier cours vs clôture de la séance précédente (pas le début de la plage de 5 jours).
    const prev = prevClose(c.bars.map((b) => [b.time, b.close] as [string, number]), Number(c.meta.regularMarketTime));
    return { symbol: s, name: r[1], price, changePct: prev > 0 ? price / prev - 1 : 0, currency: quoted(c.meta, r), logo: catalogProvider.logo(s) };
  }));
  return out.filter((x): x is LightQuote => !!x);
}

const INDICES: [string, string][] = [["^FCHI", "CAC 40"], ["^STOXX50E", "Euro Stoxx 50"], ["^GDAXI", "DAX"], ["^GSPC", "S&P 500"], ["^IXIC", "Nasdaq"], ["BTC-USD", "Bitcoin"]];

/** Grands indices (cours public Yahoo). */
export async function indexQuotes() {
  const r = await Promise.all(INDICES.map(async ([y, name]) => {
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(y)}?range=5d&interval=1d`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketKap/1.0)" }, next: { revalidate: 300 }, signal: AbortSignal.timeout(5000) });
      const r0 = (await res.json())?.chart?.result?.[0];
      const m = r0?.meta, ts: number[] = r0?.timestamp ?? [], cl: (number | null)[] = r0?.indicators?.quote?.[0]?.close ?? [];
      const p = Number(m?.regularMarketPrice);
      const prev = prevClose(ts.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), Number(cl[i])] as [string, number]), Number(m?.regularMarketTime));
      return Number.isFinite(p) ? { name, price: p, changePct: prev > 0 ? p / prev - 1 : 0, currency: typeof m?.currency === "string" && y.includes("-") ? m.currency : undefined } : null;
    } catch { return null; }
  }));
  return r.filter((x): x is { name: string; price: number; changePct: number; currency: string | undefined } => !!x);
}

/** Une ligne de la page « Toutes les entreprises ». */
export type Company = { symbol: string; name: string; sector: string; activity: string; country: string; currency: string; logo?: string };
export type CompanyFilter = { symbols?: string[]; match?: (c: { industry: string; sector: string; size: number }) => boolean; sector?: string; country?: string; region?: string; size?: number; q?: string };

/** Premières capitalisations mondiales, dans l'ordre approximatif : le référentiel ne connaît que des tranches de taille. */
const TOP = ("NVDA.US AAPL.US GOOGL.US MSFT.US AMZN.US AVGO.US 2222.SR 2330.TW META.US TSLA.US BRK-B.US LLY.US WMT.US JPM.US 005930.KO 0700.HK V.US ORCL.US MA.US XOM.US " +
  "ASML.AS JNJ.US PLTR.US 9988.HK COST.US BAC.US ABBV.US HD.US NFLX.US MC.PA PG.US ROG.SW SAP.XETRA RMS.PA AZN.LSE NOVN.SW NESN.SW TM.US 7203.TSE HSBA.LSE SHEL.LSE OR.PA SIE.XETRA RELIANCE.NSE 000660.KO 600519.SHG").split(" ");
const RANK = new Map(TOP.map((s, i) => [s, i]));
/** Place principale de quelques pays : pour une société cotée à plusieurs endroits, on montre sa cotation d'origine. */
const HOME: Record<string, string> = {
  "United States": "US", France: "PA", Germany: "XETRA", "United Kingdom": "LSE", Switzerland: "SW", Netherlands: "AS", Italy: "MI", Spain: "MC", Belgium: "BR", Sweden: "ST", Norway: "OL",
  Denmark: "CO", Finland: "HE", Japan: "TSE", Taiwan: "TW", "South Korea": "KO", India: "NSE", Singapore: "SG", Australia: "AU", Canada: "TO", Israel: "TA", Brazil: "SA", Mexico: "MX", China: "HK", "Hong Kong": "HK",
};
const weight = (r: Entry) => (RANK.has(r[0]) ? 1000 - RANK.get(r[0])! : 0) + r[7] * 100 + (r[11] ? 20 : 0) + (r[10] ? 10 : 0) + (r[0].endsWith("." + HOME[r[6]]) ? 5 : 0);
let sorted: { r: Entry; t: string; n: string }[] | null = null;
/** Une ligne par société, des plus grandes aux plus petites. */
function companies() {
  if (sorted) return sorted;
  const seen = new Set<string>();
  sorted = INDEX.filter((x) => x.r[4] !== "ETF").map((x) => ({ x, w: weight(x.r) }))
    .sort((a, b) => b.w - a.w || a.x.r[0].length - b.x.r[0].length || (a.x.r[0] < b.x.r[0] ? -1 : 1))
    .filter(({ x }) => { const k = norm(shortName(x.r[1]).replace(/&/g, "and")); return !seen.has(k) && !!seen.add(k); })
    .map(({ x }) => x);
  return sorted;
}
export const companyCount = () => companies().length;

const toCompany = (r: Entry): Company => ({
  symbol: r[0], name: shortName(r[1]), sector: r[4], activity: ACTIVITE[r[5]] ?? r[4], country: PAYS[r[6]]?.fr ?? r[6], currency: r[3], logo: catalogProvider.logo(r[0]),
});

/** Actions du référentiel selon les filtres de la page, sans les cours. */
export function listCompanies(f: CompanyFilter): Company[] {
  const words = norm(f.q ?? "").split(" ").filter(Boolean);
  const first = new Map((f.symbols ?? []).map((s, i) => [s, i]));
  const names = new Set((f.symbols ?? []).map((s) => BY_SYM.get(s)?.[1]));
  const out = companies().filter(({ r, t, n }) =>
    (!f.symbols && !f.match || first.has(r[0]) || names.has(r[1]) || !!f.match?.({ industry: r[5], sector: r[4], size: r[7] }))
    && (!f.sector || r[4] === f.sector) && (!f.country || r[6] === f.country) && (!f.region || PAYS[r[6]]?.region === f.region) && (!f.size || r[7] === f.size)
    && words.every((w) => t.startsWith(w) || n.startsWith(w) || n.includes(" " + w)));
  return out.map(({ r }) => toCompany(r));
}

/** Pays présents dans le référentiel (nom anglais, nom français), les plus représentés d'abord. */
export function countryOptions() {
  const c = new Map<string, number>();
  for (const { r } of companies()) if (PAYS[r[6]]) c.set(r[6], (c.get(r[6]) ?? 0) + 1);
  return [...c].filter(([, n]) => n >= 10).map(([en]) => ({ value: en, label: PAYS[en].fr })).sort((a, b) => a.label.localeCompare(b.label, "fr"));
}
export const sectorOptions = () => [...new Set(companies().map(({ r }) => r[4]))].sort((a, b) => a.localeCompare(b, "fr"));

export type PerfQuote = LightQuote & { w1: number; m1: number; ytd: number; y1: number };
/** Variations sur 1 semaine, 1 mois, depuis le 1er janvier et 1 an, d'après les clôtures journalières. */
export async function perfQuotes(symbols: string[]): Promise<PerfQuote[]> {
  const out = await Promise.all(symbols.map(async (s): Promise<PerfQuote | null> => {
    const c = BY_SYM.has(s) ? await chart(s, "1y", "1d", 900) : null;
    return c && perfOf(s, c.meta, c.bars, c.divisor);
  }));
  return out.filter((x): x is PerfQuote => !!x);
}

function perfOf(s: string, meta: Chart["meta"], bars: { time: string; close: number }[], divisor: number): PerfQuote | null {
  const r = BY_SYM.get(s), c = { meta, bars };
  const price = Number(meta.regularMarketPrice) / divisor;
  if (!r || !Number.isFinite(price)) return null;
  const last = c.bars.at(-1)?.time ?? new Date().toISOString().slice(0, 10);
  const since = (d: string, strict = false) => { const b = c.bars.filter((x) => (strict ? x.time < d : x.time <= d)).at(-1); return b && b.close > 0 ? price / b.close - 1 : NaN; };
  const ago = (days: number) => new Date(Date.parse(last) - days * 86400_000).toISOString().slice(0, 10);
  const prev = prevClose(c.bars.map((b) => [b.time, b.close] as [string, number]), Number(c.meta.regularMarketTime));
  const open = c.bars[0];
  // La plage d'un an commence à un ou deux jours près ; une société cotée depuis moins longtemps n'a pas de perf 1 an.
  const y1 = open && Date.parse(open.time) <= Date.parse(ago(355)) && open.close > 0 ? price / open.close - 1 : NaN;
  return { symbol: s, name: r[1], price, changePct: prev > 0 ? price / prev - 1 : 0, currency: quoted(meta, r), w1: since(ago(7)), m1: since(ago(30)), ytd: since(last.slice(0, 4) + "-01-01", true), y1 };
}

/** Mêmes chiffres pour des centaines d'actions : Yahoo répond par lots de 20 symboles au plus. Un lot en échec est ignoré. */
export async function bulkPerf(symbols: string[]): Promise<PerfQuote[]> {
  const lots = Array.from({ length: Math.ceil(symbols.length / 20) }, (_, i) => symbols.slice(i * 20, (i + 1) * 20));
  const out = await Promise.all(lots.map(async (lot): Promise<(PerfQuote | null)[]> => {
    const by = new Map(lot.map((s) => [yahoo(s), s]));
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent([...by.keys()].join(","))}&range=1y&interval=1d`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketKap/1.0)", Accept: "application/json" }, next: { revalidate: 300 }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return [];
      const j: { spark?: { result?: { symbol: string; response?: { meta: Chart["meta"]; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] }[] } } = await res.json();
      return (j.spark?.result ?? []).map((x) => {
        const s = by.get(x.symbol), r = x.response?.[0];
        if (!s || !r?.meta) return null;
        const divisor = subunit(r.meta.currency), close = r.indicators?.quote?.[0]?.close ?? [];
        const bars = (r.timestamp ?? []).flatMap((t, i) => { const c = close[i]; return c == null ? [] : [{ time: new Date(t * 1000).toISOString().slice(0, 10), close: c / divisor }]; });
        return perfOf(s, r.meta, bars, divisor);
      });
    } catch { return []; }
  }));
  return out.flat().filter((x): x is PerfQuote => !!x);
}
