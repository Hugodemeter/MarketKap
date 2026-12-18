import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * PER prévisionnel, PEG et objectif des analystes repris tels quels d'Alpha Vantage (fonction OVERVIEW, clé gratuite).
 * Rien n'est calculé ici. Quota gratuit : 25 requêtes par jour, donc chaque titre est gardé 7 jours en base
 * et on ne dépasse pas 24 appels par jour (compteur en base). Sans ALPHAVANTAGE_API_KEY : null.
 */
export type AvStats = { forwardPE: number | null; peg: number | null; targetPrice: number | null; at: string };

const TTL = 7 * 864e5, DAILY = 24;
const n = (v: unknown) => { const x = Number(v); return v == null || v === "None" || v === "-" || !Number.isFinite(x) || x === 0 ? null : x; };

async function get(key: string) { const db = await getDb(); return (await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key)))[0]?.value ?? null; }
async function put(key: string, value: string) {
  const db = await getDb();
  await db.insert(schema.appSettings).values({ key, value }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value } });
}

export async function alphaVantageStats(symbol: string): Promise<AvStats | null> {
  const k = process.env.ALPHAVANTAGE_API_KEY;
  // Alpha Vantage couvre surtout les actions américaines (symbole sans suffixe).
  if (!k || !symbol.endsWith(".US")) return null;
  const sym = symbol.slice(0, -3).replace(/-/g, ".");
  const ck = `av:${sym}`;
  const hit = await get(ck).catch(() => null);
  if (hit) { const v = JSON.parse(hit) as AvStats; if (Date.now() - Date.parse(v.at) < TTL) return v; }
  const day = new Date().toISOString().slice(0, 10), qk = `av-quota:${day}`;
  const used = Number(await get(qk).catch(() => "0")) || 0;
  if (used >= DAILY) return hit ? (JSON.parse(hit) as AvStats) : null;
  await put(qk, String(used + 1)).catch(() => {});
  const r = await fetch(`https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(sym)}&apikey=${k}`, { cache: "no-store" }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as Record<string, unknown> | null) : null;
  if (!j || !j.Symbol) return hit ? (JSON.parse(hit) as AvStats) : null; // quota atteint ou titre inconnu : on garde l'ancien chiffre
  const v: AvStats = { forwardPE: n(j.ForwardPE), peg: n(j.PEGRatio), targetPrice: n(j.AnalystTargetPrice), at: new Date().toISOString() };
  await put(ck, JSON.stringify(v)).catch(() => {});
  return v;
}
