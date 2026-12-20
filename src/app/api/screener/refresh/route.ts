import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { isAdvisor } from "@/lib/roles";
import { refreshScreener } from "@/lib/screener/store";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Remplissage manuel du screener depuis la page (conseiller) : un lot d'environ 90 s, le navigateur relance tant qu'il reste des actions. */
export async function POST() {
  const u = await getUser();
  if (!isAdvisor(u)) return NextResponse.json({ error: "Réservé au conseiller" }, { status: 403 });
  return NextResponse.json(await refreshScreener(100_000));
}
