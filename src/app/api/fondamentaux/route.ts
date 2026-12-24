import { market } from "@/lib/market";
import { usdRates } from "@/lib/market/rates";
import { rateAt, usdFin, usdQuote } from "@/lib/market/usd";

/** Diagnostic : exercices disponibles et chiffre d'affaires, dans la devise d'origine puis en dollars, pour vérifier la source des comptes et les taux de change. */
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("symbol")?.slice(0, 20);
  if (!s) return Response.json(null, { status: 400 });
  const period = new URL(req.url).searchParams.get("periode") === "trimestriel" ? "quarter" : "annual";
  const [fin, [q]] = await Promise.all([market.financials(s, period).catch(() => []), market.quotes([s]).catch(() => [])]);
  const st = await market.statements?.(s, "annual").catch(() => null);
  const from = st?.currency ?? q?.currency;
  const [fx, rep] = await Promise.all([usdRates(q?.currency, 30), usdRates(from, 30)]);
  const uq = q && fx ? usdQuote(q, fx) : null;
  const usd = rep && {
    price: uq?.price, marketCap: uq?.marketCap, rateNow: rep.now, ratesSince: rep.days[0]?.time,
    years: usdFin(fin, rep, period === "quarter" ? 3 : 12).map((f, i) => ({ year: f.year, end: f.end, revenue: f.revenue, netIncome: f.netIncome, average: fin[i].revenue ? f.revenue / fin[i].revenue : null, closing: f.end ? rateAt(rep, f.end) : null })),
  };
  return Response.json({ symbol: s, currency: from ?? null, price: q?.price ?? null, usd, marketCap: q?.marketCap ?? null, period, years: fin.map((f) => ({ year: f.year, label: f.label, revenue: f.revenue, netIncome: f.netIncome, fcf: f.freeCashFlow, shares: f.sharesOut })) });
}
