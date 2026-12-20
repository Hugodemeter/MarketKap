import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { isPremium } from "@/lib/billing";
import { liveSince } from "@/lib/live";

export const dynamic = "force-dynamic";

/** Mouvements de notre portefeuille publiés après `depuis` (ISO). Réservé aux comptes Premium : rien pour les autres. */
export async function GET(req: Request) {
  const u = await getUser();
  if (!u || !isPremium(u)) return NextResponse.json({ trades: [] }, { status: u ? 403 : 401 });
  const d = new Date(new URL(req.url).searchParams.get("depuis") ?? "");
  const since = Number.isFinite(+d) ? d : new Date(Date.now() - 60_000);
  return NextResponse.json({ trades: await liveSince(since), now: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
