import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { asPeriod, baseUrl, findOffer, subscribed } from "@/lib/billing";
import { WHOP_REF_COOKIE, whopCreateCheckout, whopEnabled } from "@/lib/whop";

const REF_COOKIE = WHOP_REF_COOKIE;

/** Tunnel : prépare le formulaire de paiement Whop pour la formule choisie (compte facultatif, créé après le paiement). */
export async function POST(req: NextRequest) {
  if (!whopEnabled()) return NextResponse.json({ error: "Paiement indisponible" }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { offre?: string; periode?: string; cgv?: boolean };
  const o = findOffer(b.offre ?? null);
  if (!o || b.cgv !== true) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const user = await getUser();
  if (user && subscribed(user)) return NextResponse.json({ error: "Tu as déjà un abonnement actif." }, { status: 409 });
  const jar = await cookies();
  const ref = jar.get(REF_COOKIE)?.value || randomBytes(16).toString("hex");
  try {
    const ch = await whopCreateCheckout(o, asPeriod(b.periode ?? null), ref, await baseUrl(), user?.id);
    jar.set(REF_COOKIE, ref, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 30 });
    return NextResponse.json({ ch, ref });
  } catch (e) {
    console.error("Whop checkout", e);
    return NextResponse.json({ error: "Le paiement n'a pas pu démarrer." }, { status: 502 });
  }
}
