import { NextResponse, type NextRequest } from "next/server";
import { syncWhopMembership, verifyWhop } from "@/lib/whop";

/** Événements Whop : abonnement activé, modifié (renouvellement, changement de formule) ou désactivé. */
export async function POST(req: NextRequest) {
  const body = await req.text();
  if (!verifyWhop(body, req.headers)) return NextResponse.json({ error: "signature invalide" }, { status: 401 });
  let event: { type?: string; data?: { id?: string; status?: string } & Record<string, unknown> };
  try { event = JSON.parse(body); } catch { return NextResponse.json({ error: "JSON invalide" }, { status: 400 }); }
  try {
    if (event.type?.startsWith("membership.") && event.data?.id && event.data.status) {
      await syncWhopMembership(event.data as Parameters<typeof syncWhopMembership>[0]);
    }
  } catch (e) {
    console.error("Whop webhook", event.type, e);
    return NextResponse.json({ error: "traitement impossible" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
