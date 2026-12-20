import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { isPremium } from "@/lib/billing";
import { runQuery } from "@/lib/screener/store";
import { sanitize } from "@/lib/screener/fields";

export const dynamic = "force-dynamic";

/** Recherche du screener : filtre (groupes ET combinés par OU), tri, page. Réservé aux comptes connectés. */
export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: "Connexion requise" }, { status: 401 });
  const query = sanitize(await req.json().catch(() => null));
  try {
    return NextResponse.json(await runQuery(query, { premium: isPremium(u), userId: u.id }));
  } catch (e) {
    console.error("screener", e);
    return NextResponse.json({ error: "Le screener est momentanément indisponible." }, { status: 500 });
  }
}
