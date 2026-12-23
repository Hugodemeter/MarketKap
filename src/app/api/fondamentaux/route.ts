import { market } from "@/lib/market";

/** Diagnostic : exercices disponibles et chiffre d'affaires, pour vérifier la source des comptes. */
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("symbol")?.slice(0, 20);
  if (!s) return Response.json(null, { status: 400 });
  // Temporaire (branche de travail) : comptes complets, pour dessiner la maquette avec de vrais chiffres.
  if (new URL(req.url).searchParams.get("detail") && process.env.VERCEL_ENV !== "production") {
    const g = (p: "annual" | "quarter" | "ttm") => market.statements?.(s, p).catch(() => null);
    const [a, q, t, bars, quote, ks] = await Promise.all([g("annual"), g("quarter"), g("ttm"), market.history(s, 30).catch(() => []), market.quotes([s]).catch(() => []), market.keyStats?.(s).catch(() => null)]);
    const cut = (x: Awaited<ReturnType<NonNullable<typeof market.statements>>> | undefined) => x && { ...x, income: x.income.map((l) => [l.key, l.kind ?? "", l.values]), balance: x.balance.map((l) => [l.key, l.kind ?? "", l.values]), cashflow: x.cashflow.map((l) => [l.key, l.kind ?? "", l.values]), prev: undefined };
    return Response.json({ a: cut(a), q: cut(q), t: cut(t), quote: quote[0], ks, bars: bars.filter((_, i) => i % 5 === 0 || i > bars.length - 260).map((b) => [b.time, +b.close.toFixed(2)]) });
  }
  const period = new URL(req.url).searchParams.get("periode") === "trimestriel" ? "quarter" : "annual";
  const [fin, [q]] = await Promise.all([market.financials(s, period).catch(() => []), market.quotes([s]).catch(() => [])]);
  return Response.json({ symbol: s, marketCap: q?.marketCap ?? null, period, years: fin.map((f) => ({ year: f.year, label: f.label, revenue: f.revenue, netIncome: f.netIncome, fcf: f.freeCashFlow, shares: f.sharesOut })) });
}
