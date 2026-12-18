import { after } from "next/server";
import { facets, runQuery, tickScreener } from "@/lib/screener/store";
import { Screener } from "./Screener";
import type { Result } from "@/lib/screener/fields";

/** Filtres financiers de la page Découvrir (moteur du screener : table pré-calculée `screener_rows`). */
export async function ScreenerSection({ premium, advisor }: { premium: boolean; advisor: boolean }) {
  let initial: Result | null = null;
  let options: Record<string, string[]> = {};
  try {
    [initial, options] = await Promise.all([runQuery({ groups: [], sort: "mcap", dir: "desc", page: 1 }, { premium }), facets()]);
  } catch (e) {
    console.error("screener", e);
  }
  // Fait avancer la mise à jour des données en arrière-plan, après l'envoi de la page.
  if (initial && initial.coverage.stale > 0) after(() => tickScreener(50_000).then(() => undefined).catch(() => undefined));
  return <Screener initial={initial} options={options} premium={premium} advisor={advisor} />;
}
