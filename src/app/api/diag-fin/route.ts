import { NextResponse } from "next/server";
import { market } from "@/lib/market";
import { currentRatios, ratioHistory } from "@/lib/analysis";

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
  const [ttm, qst, bars] = await Promise.all([
    market.statements ? market.statements(sym, "ttm").catch(() => null) : null,
    market.statements ? market.statements(sym, "quarter").catch(() => null) : null,
    market.history(sym, 30).catch(() => []),
  ]);
  const annual = st && typeof st === "object" ? st : null;
  const R = (v: number | null) => (v == null ? null : Math.abs(v) > 1e5 ? M(v) : Math.round(v * 10000) / 10000);
  const rat = quote ? currentRatios({ ttm, q: qst, annual, quote, forwardPE: ks && typeof ks === "object" ? ks.forwardPE : null }).map((g) => ({ t: g.title, i: g.items.map((x) => [x.label, R(x.value)]) })) : null;
  const ends = annual?.ends ?? [];
  const prices = ends.map((end) => { let p: number | null = null; for (const b of bars) { if (b.time <= end) p = b.close; else break; } return p; });
  const hist = annual ? ratioHistory(annual, prices).map((t) => ({ t: t.title, rows: t.rows.map((r) => [r.label, ...r.values.slice(-4).map(R)]) })) : null;
  const ttmc = ttm ? Object.fromEntries([...ttm.income, ...ttm.balance, ...ttm.cashflow].map((l) => [l.key, l.kind === "ps" ? l.values[0] : M(l.values[0])])) : null;
  return NextResponse.json({ quote, ks, ends: ends.slice(-6), prices: prices.slice(-6), ttm: ttmc, rat, hist, fin: finc, st: stc });
}
