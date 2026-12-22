import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { asPeriod, baseUrl, findOffer, subscribed } from "@/lib/billing";
import { WHOP_REF_COOKIE, checkProgramme, whopCreateCheckout, whopEnabled } from "@/lib/whop";

const REF_COOKIE = WHOP_REF_COOKIE;

/** Tunnel : prépare le formulaire de paiement Whop pour la formule choisie (compte facultatif, créé après le paiement). */
export async function POST(req: NextRequest) {
  if (!whopEnabled()) return NextResponse.json({ error: "Paiement indisponible" }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { offre?: string; periode?: string; cgv?: boolean; code?: string };
  const o = findOffer(b.offre ?? null);
  if (!o) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const user = await getUser();
  if (user && subscribed(user)) return NextResponse.json({ error: "Tu as déjà un abonnement actif." }, { status: 409 });
  const programme = b.code ? await checkProgramme(b.code, user?.id) : null;
  if (typeof programme === "string") return NextResponse.json({ error: "Ce code n'est pas valable." }, { status: 400 });
  if (programme && (o.id !== "premium" || asPeriod(b.periode ?? null) !== "mensuel")) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const jar = await cookies();
  const ref = jar.get(REF_COOKIE)?.value || randomBytes(16).toString("hex");
  try {
    const ch = await whopCreateCheckout(o, asPeriod(b.periode ?? null), ref, await baseUrl(), user?.id, programme?.id);
    jar.set(REF_COOKIE, ref, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 30 });
    return NextResponse.json({ ch, ref });
  } catch (e) {
    console.error("Whop checkout", e);
    return NextResponse.json({ error: "Le paiement n'a pas pu démarrer." }, { status: 502 });
  }
}
