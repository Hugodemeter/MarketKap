import { market } from "@/lib/market";

// TEMPORAIRE : vérification des sources de données sur l'aperçu Vercel. À supprimer.
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("s") ?? "MSFT.US";
  const [ks, st, sq, news] = await Promise.all([
    market.keyStats?.(s).catch((e) => String(e)), market.statements?.(s, "annual").catch((e) => String(e)),
    market.statements?.(s, "quarter").catch((e) => String(e)), market.news(s).catch(() => []),
  ]);
  const sum = (x: unknown) => (x && typeof x === "object" && "labels" in x ? { labels: (x as { labels: string[] }).labels, income: (x as { income: { label: string; values: unknown[] }[] }).income.map((l) => `${l.label}: ${l.values.slice(-2).join(" | ")}`), balance: (x as { balance: { label: string }[] }).balance.length, cashflow: (x as { cashflow: { label: string }[] }).cashflow.length } : x);
  return Response.json({ ks, st: sum(st), sq: sum(sq), news: news.slice(0, 3) });
}
