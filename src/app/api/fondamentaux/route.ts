import { market } from "@/lib/market";

/** Diagnostic : exercices disponibles et chiffre d'affaires, pour vérifier la source des comptes. */
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("symbol")?.slice(0, 20);
  if (!s) return Response.json(null, { status: 400 });
  if (process.env.VERCEL_ENV !== "production" && new URL(req.url).searchParams.has("fh")) {
    const k = process.env.FINNHUB_API_KEY ?? process.env.FINHUB_API;
    const j = await fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(s.replace(".US", ""))}&metric=all&token=${k}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    const m = Object.fromEntries(Object.entries(j?.metric ?? {}).filter(([n]) => /pe|forward|growth/i.test(n)));
    const ser = Object.fromEntries(Object.entries(j?.series ?? {}).map(([p, v]) => [p, { keys: Object.keys(v as object), peg: Object.fromEntries(Object.entries(v as object).filter(([n]) => /peg|forward|^pe/i.test(n)).map(([n, a]) => [n, (a as unknown[]).slice(0, 14)])) }]));
    const ks = await market.keyStats?.(s).catch(() => null);
    return Response.json({ m, ser, ks: ks && { forwardPE: ks.forwardPE, peg: ks.peg } });
  }
  const period = new URL(req.url).searchParams.get("periode") === "trimestriel" ? "quarter" : "annual";
  const [fin, [q]] = await Promise.all([market.financials(s, period).catch(() => []), market.quotes([s]).catch(() => [])]);
  return Response.json({ symbol: s, marketCap: q?.marketCap ?? null, period, years: fin.map((f) => ({ year: f.year, label: f.label, revenue: f.revenue, netIncome: f.netIncome, fcf: f.freeCashFlow, shares: f.sharesOut })) });
}
