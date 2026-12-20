import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { isAdvisor } from "@/lib/roles";
import { whopEnabled, whopPlans } from "@/lib/whop";

/** Contrôle (conseiller seulement) : plans Whop reconnus pour chaque formule. */
export async function GET() {
  const u = await getUser();
  if (!u || !isAdvisor(u)) return NextResponse.json({ error: "réservé" }, { status: 403 });
  if (!whopEnabled()) return NextResponse.json({ whop: false, message: "WHOP_API_KEY absente" });
  const p = await whopPlans();
  const show = (k: string) => p[k] ?? "introuvable";
  return NextResponse.json({ whop: true, premium_mensuel: show("premium_mensuel"), premium_annuel: show("premium_annuel"), vip_mensuel: show("vip_mensuel"), vip_annuel: show("vip_annuel") });
}
