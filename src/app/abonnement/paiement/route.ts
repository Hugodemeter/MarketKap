import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { asPeriod, billingEnabled, checkoutUrl, findOffer } from "@/lib/billing";

/** Formule choisie → page de paiement Stripe. Sans compte, on passe d'abord par l'inscription. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const offer = findOffer(q.get("offre"));
  const period = asPeriod(q.get("periode"));
  const to = (path: string) => NextResponse.redirect(new URL(path, req.url), 303);
  if (!offer) return to("/abonnement");
  const user = await getUser();
  if (!user) return to(`/inscription?offre=${offer.id}`);
  if (q.get("cgv") !== "1") return to(`/abonnement/choix?offre=${offer.id}&periode=${period}`);
  if (!billingEnabled()) return to("/abonnement?indispo=1");
  try {
    return NextResponse.redirect(await checkoutUrl(user, offer, period), 303);
  } catch (e) {
    console.error("Stripe checkout", e);
    return to("/abonnement?erreur=1");
  }
}
