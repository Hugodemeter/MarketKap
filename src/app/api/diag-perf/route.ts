// TEMPORAIRE : mesure des temps côté serveur (à retirer avant fusion). Ne renvoie que des durées et des noms de région.
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { market } from "@/lib/market";
import { allPicks } from "@/lib/picks";

export const dynamic = "force-dynamic";

async function t<T>(f: () => Promise<T>) { const s = performance.now(); try { await f(); return Math.round(performance.now() - s); } catch { return -Math.round(performance.now() - s); } }

export async function GET() {
  const host = process.env.PGHOST ?? "";
  const dbRegion = host.match(/\.([a-z0-9-]+)\.aws\.neon\.tech/)?.[1] ?? host.split(".").slice(1, 3).join(".");
  const out: Record<string, unknown> = { fn: process.env.VERCEL_REGION, dbRegion, pooled: host.includes("-pooler") };
  out.dbFirst = await t(async () => (await getDb()).execute(sql`select 1`));
  const pings = [];
  for (let i = 0; i < 5; i++) pings.push(await t(async () => (await getDb()).execute(sql`select 1`)));
  out.dbPing = pings;
  out.quote = await t(() => market.quotes(["MSFT"]));
  out.quoteAgain = await t(() => market.quotes(["MSFT"]));
  out.allPicks = await t(() => allPicks());
  out.allPicksAgain = await t(() => allPicks());
  out.news = await t(() => market.news("MSFT"));
  return Response.json(out);
}
