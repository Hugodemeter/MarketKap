import { NextResponse } from "next/server";
import { market } from "@/lib/market";
import { ratios } from "@/lib/analysis";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

// Diagnostic temporaire : chiffres affichés par l'app, pour comparaison avec Stock Analysis / Yahoo.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const sym = q.get("sym") ?? "MSFT.US";
  const per = (q.get("per") ?? "annual") as "annual" | "quarter";
  const [[quote], fin, st, ks] = await Promise.all([
    market.quotes([sym]).catch(() => []),
    market.financials(sym, per).catch((e) => String(e)),
    market.statements ? market.statements(sym, per).catch((e) => String(e)) : null,
    market.keyStats ? market.keyStats(sym).catch((e) => String(e)) : null,
  ]);
  const M = (v: number | null) => (v == null ? null : Math.round(v / 1e5) / 10);
  const stc = st && typeof st === "object" ? {
    labels: st.labels.slice(-6),
    rows: Object.fromEntries([...st.income, ...st.balance, ...st.cashflow].map((l) => [l.key, l.values.slice(-6).map((v) => (l.kind === "ps" ? v : M(v)))])),
  } : st;
  const finc = Array.isArray(fin) ? fin.slice(-6).map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === "number" && Math.abs(v) > 1e5 ? M(v) : v]))) : fin;
  const rat = quote && Array.isArray(fin) && fin.length ? ratios(fin, quote).map((g) => ({ t: g.title, i: g.items.map((x) => [x.label, x.value == null ? null : Math.round(x.value * 1000) / 1000]) })) : null;
  return NextResponse.json({ quote, ks, fin: finc, st: stc, rat });
}
