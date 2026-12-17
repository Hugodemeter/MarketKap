import { NextResponse } from "next/server";
import { tickScreener, screenerCoverage, publicRow } from "@/lib/screener/store";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** Fait avancer la mise à jour du screener d'un petit lot (une exécution à la fois). Ne renvoie que des compteurs. */
export async function GET(req: Request) {
  // Vérification : valeurs calculées d'une action (données de marché publiques, aucune donnée utilisateur).
  const check = new URL(req.url).searchParams.get("verifier");
  if (check) return NextResponse.json(await publicRow(check.slice(0, 24)).catch(() => null));
  const rep = await tickScreener(60_000).catch(() => null);
  const cov = await screenerCoverage().catch(() => null);
  return NextResponse.json({ ran: !!rep, ...(rep ?? {}), done: cov?.done ?? null, universe: cov?.universe ?? null });
}
