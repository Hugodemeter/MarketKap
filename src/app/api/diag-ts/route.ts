// Route de vérification temporaire : couverture des comptes Yahoo depuis Vercel.
import { yahooFundamentals } from "@/lib/market/yfund";
import { market } from "@/lib/market";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const syms = (sp.get("s") ?? "MC.PA").split(",");
  const out: Record<string, unknown> = {};
  await Promise.all(syms.map(async (s) => {
    const [a, q] = await Promise.all([yahooFundamentals(s, "annual"), yahooFundamentals(s, "quarter")]);
    const filled = (st: NonNullable<typeof a>["st"] | undefined) => st && [st.income, st.balance, st.cashflow].map((x) => x.filter((l) => l.values.some((v) => v != null)).length);
    out[s] = { cur: a?.currency, annual: a?.st.labels, lines: filled(a?.st), lastFin: a?.fin.at(-1), quarters: q?.st.labels, qlines: filled(q?.st) };
  }));
  const m = sp.get("m");
  if (m) out.app = { quote: await market.quotes([m]).catch((e) => String(e)), fin: (await market.financials(m).catch(() => [])).length, ks: await market.keyStats?.(m).catch((e) => String(e)) };
  return Response.json(out);
}
