import { NextResponse } from "next/server";
import { tickScreener, screenerCoverage } from "@/lib/screener/store";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** Fait avancer la mise à jour du screener d'un petit lot (une exécution à la fois). Ne renvoie que des compteurs. */
export async function GET() {
  const rep = await tickScreener(60_000).catch(() => null);
  const cov = await screenerCoverage().catch(() => null);
  return NextResponse.json({ ran: !!rep, ...(rep ?? {}), done: cov?.done ?? null, universe: cov?.universe ?? null });
}
