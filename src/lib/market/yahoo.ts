import "server-only";
import type { Earning, KeyStats, NewsItem } from "./types";

/**
 * Données publiques Yahoo Finance (estimations des analystes, calendrier des résultats, actualités avec image).
 * Usage de test uniquement, en attendant EODHD sous licence : l'interface reste utilisable si Yahoo ne répond pas.
 */
const UA = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36" };
let auth: { cookie: string; crumb: string; at: number } | null = null;

async function getAuth() {
  if (auth && Date.now() - auth.at < 6 * 3600e3) return auth;
  const r = await fetch("https://fc.yahoo.com", { headers: UA, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(5000) }).catch(() => null);
  const cookie = (r?.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!cookie) return null;
  const c = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { ...UA, cookie }, cache: "no-store", signal: AbortSignal.timeout(5000) }).catch(() => null);
  const crumb = c?.ok ? (await c.text()).trim() : "";
  if (!crumb || crumb.length > 40 || crumb.includes("<")) return null;
  auth = { cookie, crumb, at: Date.now() };
  return auth;
}

type R = Record<string, unknown>;
const o = (v: unknown): R => (v && typeof v === "object" ? (v as R) : {});
const raw = (v: unknown): number | null => {
  const x = typeof v === "number" ? v : o(v).raw;
  return typeof x === "number" && Number.isFinite(x) ? x : null;
};

/** Symbole EODHD → Yahoo (MC.PA, SAP.DE, VOD.L, AAPL…). */
export type ToYahoo = (symbol: string) => string;

async function summary(ysym: string, modules: string[]): Promise<R | null> {
  const a = await getAuth();
  if (!a) return null;
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ysym)}?modules=${modules.join(",")}&crumb=${encodeURIComponent(a.crumb)}`;
  const res = await fetch(url, { headers: { ...UA, cookie: a.cookie }, next: { revalidate: 3 * 3600 }, signal: AbortSignal.timeout(7000) }).catch(() => null);
  if (!res?.ok) { if (res?.status === 401) auth = null; return null; }
  const j = await res.json().catch(() => null);
  return ((o(o(j).quoteSummary).result as R[] | undefined) ?? [])[0] ?? null;
}

/** « 2025-09-30 » → « T3 2025 » (trimestre calendaire de clôture). */
export const qLabel = (end: string) => {
  const d = new Date(Date.parse(end) - 15 * 864e5);
  return `T${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}`;
};
const day = (ts: number | null) => (ts ? new Date(ts * 1000).toISOString().slice(0, 10) : "");

/** Chiffres clés et résultats (passés et à venir) ; `revActuals` : CA réel par trimestre (« T3 2025 ») venant des comptes. */
export async function yahooKeyStats(ysym: string, revActuals: Map<string, number> = new Map(), epsActuals: Map<string, number> = new Map()): Promise<KeyStats | null> {
  const s = await summary(ysym, ["financialData", "defaultKeyStatistics", "summaryDetail", "calendarEvents", "earningsHistory", "earningsTrend", "assetProfile", "earnings"]);
  if (!s) return null;
  const fd = o(s.financialData), ks = o(s.defaultKeyStatistics), sd = o(s.summaryDetail), ce = o(o(s.calendarEvents).earnings), ap = o(s.assetProfile);
  const ec = o(o(s.earnings).earningsChart), fc = o(o(s.earnings).financialsChart);

  const map = new Map<string, Earning>();
  // CA trimestriels publiés par Yahoo (« 3Q2025 ») en complément des comptes.
  for (const r of (fc.quarterly as R[] | undefined) ?? []) {
    const m = /^(\d)Q(\d{4})$/.exec(String(r.date ?? ""));
    if (m && raw(r.revenue) != null && !revActuals.has(`T${m[1]} ${m[2]}`)) revActuals.set(`T${m[1]} ${m[2]}`, raw(r.revenue)!);
  }
  // Historique long des BPA réels (comptes), sans estimation.
  for (const [p, v] of epsActuals) map.set(p, { period: p, date: "", epsEst: null, epsAct: v, revEst: null, revAct: revActuals.get(p) ?? null });
  for (const h of (o(s.earningsHistory).history as R[] | undefined) ?? []) {
    const end = String(o(h.quarter).fmt ?? "");
    if (!end) continue;
    const p = qLabel(end), prev = map.get(p);
    map.set(p, { period: p, date: prev?.date ?? "", epsEst: raw(h.epsEstimate), epsAct: raw(h.epsActual) ?? prev?.epsAct ?? null, revEst: null, revAct: revActuals.get(p) ?? null });
  }
  // Dates de publication passées quand Yahoo les donne.
  for (const q of (ec.quarterly as R[] | undefined) ?? []) {
    const m = /^(\d)Q(\d{4})$/.exec(String(q.date ?? ""));
    const e = m && map.get(`T${m[1]} ${m[2]}`);
    if (e && raw(q.reportedDate)) e.date = day(raw(q.reportedDate));
  }
  // Trimestres à venir : consensus BPA et CA.
  const next = ((ce.earningsDate as unknown[] | undefined) ?? []).map(raw).filter((x): x is number => x != null)[0] ?? null;
  for (const t of (o(s.earningsTrend).trend as R[] | undefined) ?? []) {
    if (t.period !== "0q" && t.period !== "+1q") continue;
    const p = qLabel(String(t.endDate ?? ""));
    if (map.get(p)?.epsAct != null) continue;
    map.set(p, { period: p, date: t.period === "0q" && next ? day(next) : "", epsEst: raw(o(t.earningsEstimate).avg), epsAct: null, revEst: raw(o(t.revenueEstimate).avg), revAct: null });
  }
  const ord = (p: string) => { const [q, y] = p.split(" "); return Number(y) * 4 + Number(q.slice(1)); };
  const earnings = [...map.values()].sort((a, b) => ord(a.period) - ord(b.period)).slice(-12);
  const ceo = ((ap.companyOfficers as R[] | undefined) ?? []).find((x) => /chief executive|ceo/i.test(String(x.title ?? "")));
  return {
    forwardPE: raw(sd.forwardPE) ?? raw(ks.forwardPE),
    peg: raw(ks.pegRatio),
    targetPrice: raw(fd.targetMeanPrice),
    analysts: raw(fd.numberOfAnalystOpinions),
    rating: typeof fd.recommendationKey === "string" ? fd.recommendationKey : undefined,
    earnings,
    employees: raw(ap.fullTimeEmployees),
    ceo: ceo ? String(ceo.name ?? "") : undefined,
    hq: [ap.city, ap.state ?? ap.country].filter(Boolean).join(", ") || undefined,
  };
}

/** Actualités Yahoo d'une valeur, avec éditeur et vignette. */
export async function yahooNews(ysym: string): Promise<NewsItem[]> {
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(ysym)}&quotesCount=0&newsCount=12&enableFuzzyQuery=false`;
  const res = await fetch(url, { headers: UA, next: { revalidate: 1800 }, signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (!res?.ok) return [];
  const j = (await res.json().catch(() => null)) as R | null;
  return ((j?.news as R[] | undefined) ?? []).map((n) => {
    const res = (o(n.thumbnail).resolutions as R[] | undefined) ?? [];
    const img = res.find((r) => Number(r.width) <= 240) ?? res.at(-1);
    const t = Number(n.providerPublishTime) || 0;
    return { title: String(n.title ?? ""), url: typeof n.link === "string" ? n.link : undefined, source: typeof n.publisher === "string" ? n.publisher : undefined, summary: "", image: img ? String(img.url) : undefined, time: t * 1000, date: day(t) || new Date().toISOString().slice(0, 10) };
  }).filter((n) => n.title);
}
