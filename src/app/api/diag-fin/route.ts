import { NextResponse, type NextRequest } from "next/server";
import { market } from "@/lib/market";
import { buildView } from "@/lib/market/view";

/** TEMPORAIRE : vérification des données depuis Vercel (à retirer avant la fusion). */
export async function GET(req: NextRequest) {
  const sym = req.nextUrl.searchParams.get("sym") ?? "MSFT.US";
  const ysym = req.nextUrl.searchParams.get("y") ?? sym.replace(/\.US$/, "");
  const types = (req.nextUrl.searchParams.get("t") ?? "trailingForwardPeRatio,trailingPegRatio,trailingPeRatio,trailingMarketCap,trailingEnterpriseValue,quarterlyForwardPeRatio").split(",");
  const url = `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(ysym)}?symbol=${encodeURIComponent(ysym)}&type=${types.join(",")}&period1=493590046&period2=${Math.floor(Date.now() / 1000)}`;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36" }, cache: "no-store" });
  const j = r.ok ? await r.json() : await r.text();
  const ts: Record<string, unknown> = {};
  for (const x of (j?.timeseries?.result ?? []) as Record<string, unknown>[]) { const t = ((x.meta as { type?: string[] })?.type ?? [])[0]; if (t) ts[t] = ((x[t] as { asOfDate: string; reportedValue?: { raw: number } }[] | undefined) ?? []).slice(-3).map((p) => [p.asOfDate, p.reportedValue?.raw]); }
  const short = async (p: "annual" | "quarter" | "ttm") => {
    const st = await market.statements?.(sym, p).catch(() => null);
    return st && { labels: st.labels, ends: st.ends, income: st.income.map((l) => [l.key, ...l.values]) };
  };
  if (req.nextUrl.searchParams.get("v")) {
    const [a, t] = await Promise.all([market.statements!(sym, "annual"), market.statements!(sym, "ttm")]);
    const v = a && buildView("resultat", a, { ttm: t, step: 1 });
    const f = (x: number | null) => (x == null ? null : Math.abs(x) < 50 ? Math.round(x * 1e4) / 1e4 : Math.round(x / 1e4) / 100);
    return NextResponse.json({ cur: a?.currency, ttmCur: t?.currency, ttmEnd: t?.ends, prevEnd: t?.prev?.ends, cols: v?.cols, main: v?.main.map((r) => [r.label, ...r.values.map(f)]), extra: v?.extra.map((r) => [r.label, ...r.values.map(f)]) });
  }
  const out = req.nextUrl.searchParams.get("st") ? { annual: await short("annual"), ttm: await short("ttm"), quarter: await short("quarter") } : {};
  return NextResponse.json({ status: r.status, ts, quote: (await market.quotes([sym]).catch(() => []))[0], ...out });
}
