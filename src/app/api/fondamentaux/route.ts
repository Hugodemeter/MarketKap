import { market } from "@/lib/market";

/** Diagnostic : exercices disponibles et chiffre d'affaires, pour vérifier la source des comptes. */
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("symbol")?.slice(0, 20);
  if (!s) return Response.json(null, { status: 400 });
  const period = new URL(req.url).searchParams.get("periode") === "trimestriel" ? "quarter" : "annual";
  const [fin, [q]] = await Promise.all([market.financials(s, period).catch(() => []), market.quotes([s]).catch(() => [])]);
  return Response.json({ symbol: s, marketCap: q?.marketCap ?? null, period, years: fin.map((f) => ({ year: f.year, label: f.label, revenue: f.revenue, netIncome: f.netIncome, fcf: f.freeCashFlow, shares: f.sharesOut })) });
}
