import "server-only";
import { unstable_cache } from "next/cache";
import { like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { SCREEN_UNIVERSE } from "@/lib/discover";

export type Receipt = { symbol: string; code: string; perf: number; logo?: string };
export type Receipts = { mode: "calls" | "screen"; items: Receipt[]; total: number };

/** Seuil de mise en avant : seules les lignes à +200 % ou plus apparaissent, en le disant clairement. */
export const MIN_PERF = 2;

const code = (s: string) => s.replace(/\.[A-Z]+$/, "");

/** Performance sur 5 ans des mid-caps suivies par la méthode. */
const screenYear = unstable_cache(
  async (): Promise<{ symbol: string; perf: number }[]> => {
    const syms = SCREEN_UNIVERSE;
    const out: { symbol: string; perf: number }[] = [];
    for (let i = 0; i < syms.length; i += 6) {
      const part = await Promise.all(syms.slice(i, i + 6).map(async (s) => {
        const bars = await market.history(s, 5).catch(() => []);
        if (bars.length < 200) return null;
        const p = bars.at(-1)!.close / bars[0].close - 1;
        return isFinite(p) ? { symbol: s, perf: p } : null;
      }));
      out.push(...part.filter((x): x is { symbol: string; perf: number } => !!x));
    }
    return out;
  },
  ["receipts-screen-5y-v1"],
  { revalidate: 6 * 3600 },
);

/**
 * Tuiles « Notre recette » : la performance réelle des calls publiés (depuis le prix d'entrée, ou jusqu'à la sortie).
 * Seules les lignes à +200 % ou plus sont montrées, et la page dit que c'est une sélection (combien sur combien).
 * Tant qu'il n'y a pas 6 calls au-dessus du seuil, on montre les mid-caps suivies sur 5 ans, présentées comme telles.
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
    const best = items.filter((r) => r.perf >= MIN_PERF).sort((a, b) => b.perf - a.perf);
    if (best.length >= 6) return { mode: "calls", items: best, total: items.length };
  }
  const rows = await screenYear().catch(() => []);
  const best = rows.filter((r) => r.perf >= MIN_PERF).sort((a, b) => b.perf - a.perf);
  return { mode: "screen", total: rows.length, items: best.map((r) => ({ ...r, code: code(r.symbol), logo: market.logo(r.symbol) })) };
}
