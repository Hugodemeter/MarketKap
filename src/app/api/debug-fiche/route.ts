import { market } from "@/lib/market";
import type { Statements } from "@/lib/market/types";

// TEMPORAIRE : vérification des sources de données sur l'aperçu Vercel. À supprimer.
const UA = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36" };
async function probe() {
  const out: Record<string, unknown> = {};
  try {
    const r = await fetch("https://fc.yahoo.com", { headers: UA, redirect: "manual", cache: "no-store" });
    const ck = r.headers.getSetCookie?.() ?? [];
    out.fc = { status: r.status, cookies: ck.length, names: ck.map((c) => c.split("=")[0]) };
    const cookie = ck.map((c) => c.split(";")[0]).join("; ");
    const c = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { ...UA, cookie }, cache: "no-store" });
    const t = await c.text();
    out.crumb = { status: c.status, len: t.length, head: t.slice(0, 30) };
    const q = await fetch(`https://query2.finance.yahoo.com/v10/finance/quoteSummary/MSFT?modules=financialData&crumb=${encodeURIComponent(t)}`, { headers: { ...UA, cookie }, cache: "no-store" });
    out.qs = { status: q.status, head: (await q.text()).slice(0, 200) };
  } catch (e) { out.err = String(e); }
  try {
    const s = await fetch("https://query1.finance.yahoo.com/v1/finance/search?q=MSFT&quotesCount=0&newsCount=3", { headers: UA, cache: "no-store" });
    out.search = { status: s.status, head: (await s.text()).slice(0, 300) };
  } catch (e) { out.serr = String(e); }
  return out;
}
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("s") ?? "MSFT.US";
  if (new URL(req.url).searchParams.has("probe")) return Response.json(await probe());
  const [ks, st, sq, news] = await Promise.all([
    market.keyStats?.(s).catch((e) => String(e)), market.statements?.(s, "annual").catch(() => null),
    market.statements?.(s, "quarter").catch(() => null), market.news(s).catch(() => []),
  ]);
  const sum = (x: Statements | null | undefined) => x && { labels: x.labels, income: x.income.map((l) => `${l.label}: ${l.values.slice(-2).join(" | ")}`), balance: x.balance.length, cashflow: x.cashflow.length };
  return Response.json({ ks, st: sum(st), sq: sum(sq), news: news.slice(0, 3) });
}
