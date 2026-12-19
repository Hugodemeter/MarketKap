// TEMPORAIRE : vérification de l'onglet Forecast avec les vraies données Finnhub sur Vercel. À supprimer.
import { Forecast } from "@/components/Forecast";
import { finnhubForecast } from "@/lib/market/finnhub";
import { market } from "@/lib/market";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const symbol = ((await searchParams).s ?? "NVDA.US").toUpperCase();
  const [profile, [quote], fc, bars] = await Promise.all([market.profile(symbol), market.quotes([symbol]), finnhubForecast(symbol).catch(() => null), market.history(symbol, 2).catch(() => [])]);
  if (!profile || !quote) return <p>introuvable</p>;
  return <section className="band"><div className="wrap"><Forecast symbol={symbol} name={profile.name} price={quote.price} currency={profile.currency} bars={bars} fc={fc} target={fc?.target ? { ...fc.target, source: "Finnhub" } : null} /><pre style={{ fontSize: 10 }}>{JSON.stringify({ target: fc?.target, n: fc?.trends.length, s: fc?.surprises.length })}</pre></div></section>;
}
