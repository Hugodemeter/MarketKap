// Route de vérification temporaire : profondeur d'historique par titre.
import { market } from "@/lib/market";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const syms = (new URL(req.url).searchParams.get("s") ?? "MSFT.US").split(",");
  const out: Record<string, unknown> = {};
  await Promise.all(syms.map(async (s) => {
    const [a, q, h] = await Promise.all([market.financials(s, "annual").catch(() => []), market.financials(s, "quarter").catch(() => []), market.history(s, 30).catch(() => [])]);
    out[s] = { annual: a.map((x) => x.year), quarters: q.length, q0: q[0]?.label, prices: h.length, from: h[0]?.time };
  }));
  return Response.json(out);
}
