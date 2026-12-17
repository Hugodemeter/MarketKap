import { requireMember, isPremium } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { after } from "next/server";
import { facets, runQuery, tickScreener } from "@/lib/screener/store";
import { Screener } from "@/components/Screener";
import type { Result } from "@/lib/screener/fields";

export const metadata = { title: "Stock Screener" };
export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** Stock Screener : recherche d'actions par critères fondamentaux, sur la table pré-calculée `screener_rows`. */
export default async function ScreenerPage() {
  const me = await requireMember();
  const premium = isPremium(me);
  let initial: Result | null = null;
  let options: Record<string, string[]> = {};
  try {
    [initial, options] = await Promise.all([runQuery({ groups: [], sort: "mcap", dir: "desc", page: 1 }, { premium }), facets()]);
  } catch (e) {
    console.error("screener page", e);
  }
  // Fait avancer la mise à jour des données en arrière-plan, après l'envoi de la page.
  if (initial && initial.coverage.stale > 0) after(() => tickScreener(50_000).then(() => undefined).catch(() => undefined));
  return (
    <div className="wrap scr">
      <Screener initial={initial} options={options} premium={premium} advisor={isAdvisor(me)} />
    </div>
  );
}
