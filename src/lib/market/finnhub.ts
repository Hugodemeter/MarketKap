import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * PER prévisionnel repris tels quels de Finnhub (/stock/metric, clé gratuite FINNHUB_API_KEY ou FINHUB_API).
 * Rien n'est calculé ici. Chaque titre est gardé 24 h en base pour rester loin de la limite gratuite (60 appels/min).
 */
export type FhStats = { forwardPE: number | null; peg: number | null; targetPrice: number | null; at: string };

const TTL = 864e5;
const n = (v: unknown) => { const x = Number(v); return v == null || !Number.isFinite(x) || x === 0 ? null : x; };

async function get(key: string) { const db = await getDb(); return (await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key)))[0]?.value ?? null; }
async function put(key: string, value: string) {
  const db = await getDb();
  await db.insert(schema.appSettings).values({ key, value }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value } });
}

/** Réponse brute de Finnhub (diagnostic et lecture des champs). */
export async function finnhubMetric(sym: string): Promise<Record<string, unknown> | null> {
  const k = (process.env.FINNHUB_API_KEY ?? process.env.FINHUB_API);
  if (!k) return null;
  const r = await fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(sym)}&metric=all&token=${k}`, { cache: "no-store" }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { metric?: Record<string, unknown> } | null) : null;
  return j?.metric && Object.keys(j.metric).length ? j.metric : null;
}

export async function finnhubStats(symbol: string): Promise<FhStats | null> {
  // Finnhub gratuit : actions américaines (symbole sans suffixe).
  if (!(process.env.FINNHUB_API_KEY ?? process.env.FINHUB_API) || !symbol.endsWith(".US")) return null;
  const sym = symbol.slice(0, -3).replace(/-/g, ".");
  const ck = `fh2:${sym}`;
  const hit = await get(ck).catch(() => null);
  if (hit) { const v = JSON.parse(hit) as FhStats; if (Date.now() - Date.parse(v.at) < TTL) return v; }
  const m = await finnhubMetric(sym);
  if (!m) return hit ? (JSON.parse(hit) as FhStats) : null;
  const v: FhStats = { forwardPE: n(m.forwardPE), peg: null /* pegTTM de Finnhub = PEG historique (1,18 pour Vertiv), pas le PEG prévisionnel de référence (0,49) : non affiché */, targetPrice: null, at: new Date().toISOString() };
  await put(ck, JSON.stringify(v)).catch(() => {});
  return v;
}

/** Prévisions d'analystes reprises telles quelles de Finnhub (aucun chiffre calculé ici). */
export type FhTrend = { period: string; strongBuy: number; buy: number; hold: number; sell: number; strongSell: number };
export type FhSurprise = { period: string; quarter: number; year: number; actual: number | null; estimate: number | null; surprisePercent: number | null };
export type FhTarget = { high: number | null; low: number | null; mean: number | null; median: number | null; updated: string | null };
export type FhForecast = { trends: FhTrend[]; surprises: FhSurprise[]; target: FhTarget | null; at: string };

async function fh<T>(path: string): Promise<T | null> {
  const k = (process.env.FINNHUB_API_KEY ?? process.env.FINHUB_API);
  if (!k) return null;
  const r = await fetch(`https://finnhub.io/api/v1${path}&token=${k}`, { cache: "no-store" }).catch(() => null);
  return r?.ok ? ((await r.json().catch(() => null)) as T | null) : null;
}

export async function finnhubForecast(symbol: string): Promise<FhForecast | null> {
  if (!(process.env.FINNHUB_API_KEY ?? process.env.FINHUB_API) || !symbol.endsWith(".US")) return null;
  const sym = encodeURIComponent(symbol.slice(0, -3).replace(/-/g, "."));
  const ck = `fhf:${sym}`;
  const hit = await get(ck).catch(() => null);
  if (hit) { const v = JSON.parse(hit) as FhForecast; if (Date.now() - Date.parse(v.at) < TTL) return v; }
  const [rec, earn, pt] = await Promise.all([
    fh<Record<string, unknown>[]>(`/stock/recommendation?symbol=${sym}`),
    fh<Record<string, unknown>[]>(`/stock/earnings?symbol=${sym}`),
    // Objectifs de cours : réservés à l'offre payante de Finnhub ; repris seulement si la réponse en contient.
    fh<Record<string, unknown>>(`/stock/price-target?symbol=${sym}`),
  ]);
  const i = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
  const trends = (Array.isArray(rec) ? rec : []).map((r) => ({ period: String(r.period ?? ""), strongBuy: i(r.strongBuy), buy: i(r.buy), hold: i(r.hold), sell: i(r.sell), strongSell: i(r.strongSell) }))
    .filter((t) => t.period && t.strongBuy + t.buy + t.hold + t.sell + t.strongSell > 0).sort((a, b) => b.period.localeCompare(a.period));
  const f = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const surprises = (Array.isArray(earn) ? earn : []).map((e) => ({ period: String(e.period ?? ""), quarter: i(e.quarter), year: i(e.year), actual: f(e.actual), estimate: f(e.estimate), surprisePercent: f(e.surprisePercent) }))
    .filter((e) => e.period).sort((a, b) => b.period.localeCompare(a.period));
  const target = pt && n(pt.targetMean) ? { high: n(pt.targetHigh), low: n(pt.targetLow), mean: n(pt.targetMean), median: n(pt.targetMedian), updated: pt.lastUpdated ? String(pt.lastUpdated).slice(0, 10) : null } : null;
  if (!trends.length && !surprises.length && !target) return hit ? (JSON.parse(hit) as FhForecast) : null;
  const v: FhForecast = { trends, surprises, target, at: new Date().toISOString() };
  await put(ck, JSON.stringify(v)).catch(() => {});
  return v;
}
