import "server-only";
import { unstable_cache } from "next/cache";
import { like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { SCREEN_UNIVERSE } from "@/lib/discover";

export type Receipt = { symbol: string; code: string; perf: number; logo?: string };
export type Receipts = { mode: "calls" | "screen"; items: Receipt[] };

const code = (s: string) => s.replace(/\.[A-Z]+$/, "");

/** Performance d'un an des mid-caps suivies par la méthode, gagnantes comme perdantes. */
const screenYear = unstable_cache(
  async (): Promise<{ symbol: string; perf: number }[]> => {
    const syms = SCREEN_UNIVERSE.slice(0, 18);
    const out: { symbol: string; perf: number }[] = [];
    for (let i = 0; i < syms.length; i += 6) {
      const part = await Promise.all(syms.slice(i, i + 6).map(async (s) => {
        const bars = await market.history(s, 1).catch(() => []);
        if (bars.length < 20) return null;
        const p = bars.at(-1)!.close / bars[0].close - 1;
        return isFinite(p) ? { symbol: s, perf: p } : null;
      }));
      out.push(...part.filter((x): x is { symbol: string; perf: number } => !!x));
    }
    return out;
  },
  ["receipts-screen-v1"],
  { revalidate: 6 * 3600 },
);

/**
 * Tuiles « Notre recette » : la performance réelle des calls publiés (depuis le prix d'entrée, ou jusqu'à la sortie).
 * Tant qu'il y a moins de 6 calls, on montre plutôt la performance sur un an des mid-caps suivies, présentée comme telle.
 */
export async function receipts(): Promise<Receipts> {
  const db = await getDb();
  const calls = await db.select().from(schema.calls).where(like(schema.calls.symbol, "%.%")).catch(() => []);
  if (calls.length >= 6) {
    const open = [...new Set(calls.filter((c) => c.status === "open").map((c) => c.symbol))];
    const q = open.length ? await market.quotes(open).catch(() => []) : [];
    const px = Object.fromEntries(q.map((x) => [x.symbol, x.price]));
    const items = calls
      .map((c) => {
        const last = c.status === "closed" && c.exitPrice ? c.exitPrice : px[c.symbol];
        const perf = last && c.entryPrice ? last / c.entryPrice - 1 : NaN;
        return { symbol: c.symbol, code: code(c.symbol), perf, logo: market.logo(c.symbol) };
      })
      .filter((r) => isFinite(r.perf));
    if (items.length >= 6) return { mode: "calls", items };
  }
  const rows = await screenYear().catch(() => []);
  return { mode: "screen", items: rows.map((r) => ({ ...r, code: code(r.symbol), logo: market.logo(r.symbol) })) };
}
