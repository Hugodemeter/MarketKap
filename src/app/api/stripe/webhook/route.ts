import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { stripe, syncSubscription } from "@/lib/billing";

/** Événements Stripe : paiement validé, renouvellement, changement de formule, résiliation. */
export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers.get("stripe-signature");
  if (!secret || !sig) return NextResponse.json({ error: "non configuré" }, { status: 400 });
  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(await req.text(), sig, secret);
  } catch {
    return NextResponse.json({ error: "signature invalide" }, { status: 400 });
  }
  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        if (s.mode === "subscription" && typeof s.subscription === "string") {
          await syncSubscription(await stripe().subscriptions.retrieve(s.subscription), s.client_reference_id ?? undefined);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object);
        break;
      case "invoice.payment_failed":
      case "invoice.paid": {
        // Renouvellement payé ou refusé : on relit l'abonnement (statut active / past_due).
        const sub = event.data.object.parent?.subscription_details?.subscription;
        if (sub) await syncSubscription(await stripe().subscriptions.retrieve(typeof sub === "string" ? sub : sub.id));
        break;
      }
    }
  } catch (e) {
    console.error("Stripe webhook", event.type, e);
    return NextResponse.json({ error: "traitement impossible" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
