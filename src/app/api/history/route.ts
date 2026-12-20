import { market } from "@/lib/market";

/** Diagnostic : nombre de barres d'historique et bornes, pour vérifier la source de cours. */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const s = u.get("symbol")?.slice(0, 20);
  if (!s) return Response.json(null, { status: 400 });
  const bars = await market.history(s, Number(u.get("ans")) || 1).catch(() => []);
  return Response.json({ symbol: s, bars: bars.length, first: bars[0] ?? null, last: bars.at(-1) ?? null });
}
