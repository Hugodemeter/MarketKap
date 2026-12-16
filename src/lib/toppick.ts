import "server-only";
import { and, desc, eq, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { screen } from "@/lib/strategy";

const WEEK = 7 * 86400e3;

export type TopPick = { symbol: string; name: string; logo?: string; title: string; thesis: string | null; price: number; currency: string; entryPrice: number | null; targetPrice: number | null; since: Date | null; fromCall: boolean };

/** Top Pick de la semaine : le dernier call publié (de préférence cette semaine) ; à défaut, la meilleure entreprise filtrée par la méthode. */
export async function topPickOfWeek(): Promise<TopPick | null> {
  const db = await getDb();
  const open = await db.select().from(schema.calls).where(and(eq(schema.calls.status, "open"), like(schema.calls.symbol, "%.%"))).orderBy(desc(schema.calls.createdAt)).limit(10).catch(() => []);
  const c = open.find((x) => Date.now() - x.createdAt.getTime() < WEEK) ?? open[0];
  if (c) {
    const [q] = await market.quotes([c.symbol]).catch(() => []);
    return { symbol: c.symbol, name: c.name, logo: market.logo(c.symbol), title: c.title, thesis: c.thesis, price: q?.price ?? c.entryPrice, currency: q?.currency ?? c.currency, entryPrice: c.entryPrice, targetPrice: c.targetPrice, since: c.createdAt, fromCall: true };
  }
  const p = (await screen().catch(() => [])).filter((x) => (x.metrics.growth ?? 0) > 0.15).sort((a, b) => b.score - a.score)[0];
  if (!p) return null;
  const pc = (v: number | null) => (v == null ? "" : `${Math.round(v * 100)} %`);
  return { symbol: p.symbol, name: p.name, logo: p.logo, title: `Chiffre d'affaires +${pc(p.metrics.growth)} par an sur 3 ans${p.metrics.marginDelta && p.metrics.marginDelta > 0 ? ", marges en hausse" : ""}`, thesis: null, price: p.price, currency: p.currency, entryPrice: null, targetPrice: null, since: null, fromCall: false };
}
