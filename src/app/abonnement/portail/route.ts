import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { billingEnabled, portalUrl } from "@/lib/billing";

/** Espace client Stripe : changer de formule, moyen de paiement, factures, résiliation. */
export async function GET(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/connexion", req.url), 303);
  const url = billingEnabled() ? await portalUrl(user).catch((e) => { console.error("Stripe portal", e); return null; }) : null;
  return NextResponse.redirect(url ?? new URL("/abonnement", req.url), 303);
}
