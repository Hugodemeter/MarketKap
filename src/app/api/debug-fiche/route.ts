import { market } from "@/lib/market";
import type { Statements } from "@/lib/market/types";

// TEMPORAIRE : vérification des sources de données sur l'aperçu Vercel. À supprimer.
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("s") ?? "MSFT.US";
  const [ks, st, sq, news] = await Promise.all([
    market.keyStats?.(s).catch((e) => String(e)), market.statements?.(s, "annual").catch(() => null),
    market.statements?.(s, "quarter").catch(() => null), market.news(s).catch(() => []),
  ]);
  const sum = (x: Statements | null | undefined) => x && { labels: x.labels, income: x.income.map((l) => `${l.label}: ${l.values.slice(-2).join(" | ")}`), balance: x.balance.length, cashflow: x.cashflow.length };
  return Response.json({ ks, st: sum(st), sq: sum(sq), news: news.slice(0, 3) });
}
