import "server-only";
import { and, desc, eq, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { screen } from "@/lib/strategy";
import { usdConverter } from "@/lib/market/rates";
import { PICK_YEAR } from "@/lib/offers";


export type TopPick = { symbol: string; name: string; logo?: string; title: string; thesis: string | null; price: number; currency: string; entryPrice: number | null; targetPrice: number | null; since: Date | null; fromCall: boolean };

/** Prix du pick en dollars, au taux du jour : performance et potentiel restent ceux de la devise de cotation. */
async function inUsd(t: TopPick): Promise<TopPick> {
  const u = await usdConverter([t.currency]), k = u.rate(t.currency);
  return { ...t, price: t.price * k, entryPrice: t.entryPrice && t.entryPrice * k, targetPrice: t.targetPrice && t.targetPrice * k, currency: u.currency(t.currency) };
}

/** Choisit le Top Pick de la semaine sans intervention humaine : la meilleure entreprise filtrée par la méthode
 *  (CA > 15 %/an), hors des titres déjà retenus les 8 dernières semaines. Appelé chaque lundi par le cron. */
export async function pickWeekly() {
  const db = await getDb();
  const recent = await db.select({ symbol: schema.weeklyPicks.symbol }).from(schema.weeklyPicks).orderBy(desc(schema.weeklyPicks.pickedAt)).limit(8);
  const skip = new Set(recent.map((r) => r.symbol));
  const ranked = (await screen().catch(() => [])).filter((x) => (x.metrics.growth ?? 0) > 0.15).sort((a, b) => b.score - a.score);
  const p = ranked.find((x) => !skip.has(x.symbol)) ?? ranked[0];
  if (!p) return null;
  const pc = (v: number | null) => (v == null ? "" : `${Math.round(v * 100)} %`);
  const title = `Chiffre d'affaires +${pc(p.metrics.growth)} par an sur 3 ans${p.metrics.marginDelta && p.metrics.marginDelta > 0 ? ", marges en hausse" : ""}`;
  const [row] = await db.insert(schema.weeklyPicks).values({ symbol: p.symbol, name: p.name, logo: p.logo ?? null, title, entryPrice: p.price, currency: p.currency }).returning();
  return row;
}

/** Top Pick de la semaine : le dernier choisi par le cron du lundi (le tout premier est choisi à la première visite). */
export async function topPickOfWeek(): Promise<TopPick | null> {
  const db = await getDb();
  let [w] = await db.select().from(schema.weeklyPicks).orderBy(desc(schema.weeklyPicks.pickedAt)).limit(1).catch(() => []);
  if (!w) w = (await pickWeekly().catch(() => null)) ?? (undefined as never);
  if (!w) return null;
  const [q] = await market.quotes([w.symbol]).catch(() => []);
  return inUsd({ symbol: w.symbol, name: w.name, logo: w.logo ?? market.logo(w.symbol), title: w.title, thesis: null, price: q?.price ?? w.entryPrice, currency: q?.currency ?? w.currency, entryPrice: w.entryPrice, targetPrice: null, since: w.pickedAt, fromCall: false });
}

/** Notre #1 stock pick de l'année : le call en cours marqué pour PICK_YEAR par le conseiller. */
export async function yearPick(): Promise<TopPick | null> {
  const db = await getDb();
  const [c] = await db.select().from(schema.calls).where(and(eq(schema.calls.pickYear, PICK_YEAR), eq(schema.calls.status, "open"))).orderBy(desc(schema.calls.createdAt)).limit(1).catch(() => []);
  if (!c) return null;
  const [q] = await market.quotes([c.symbol]).catch(() => []);
  return inUsd({ symbol: c.symbol, name: c.name, logo: market.logo(c.symbol), title: c.title, thesis: c.thesis, price: q?.price ?? c.entryPrice, currency: q?.currency ?? c.currency, entryPrice: c.entryPrice, targetPrice: c.targetPrice, since: c.createdAt, fromCall: true });
}

/** Existe-t-il un pick (sans rien en révéler) ? Pour afficher la carte floutée aux comptes gratuits. */
export async function hasYearPick() {
  const db = await getDb();
  const r = await db.select({ id: schema.calls.id }).from(schema.calls).where(and(eq(schema.calls.pickYear, PICK_YEAR), eq(schema.calls.status, "open"))).limit(1).catch(() => []);
  return r.length > 0;
}
