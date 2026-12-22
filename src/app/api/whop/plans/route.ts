import { NextResponse } from "next/server";
import { whopDiag, whopEnabled, whopPlans, whopPromoIssues, whopWelcomePromo } from "@/lib/whop";

export const dynamic = "force-dynamic";

/** Contrôle de la connexion Whop : plans reconnus pour chaque formule + diagnostic (aucun secret affiché). */
export async function GET() {
  if (!whopEnabled()) return NextResponse.json({ whop: false, message: "WHOP_API_KEY absente de Vercel" });
  const p = await whopPlans(true);
  const show = (k: string) => p[k] ?? "introuvable";
  const code = await whopWelcomePromo(true);
  return NextResponse.json({
    whop: true,
    premium_mensuel: show("premium_mensuel"), premium_annuel: show("premium_annuel"),
    vip_mensuel: show("vip_mensuel"), vip_annuel: show("vip_annuel"),
    code_bienvenue: code, code_bienvenue_ecarts: whopPromoIssues,
    webhook_secret: !!process.env.WHOP_WEBHOOK_SECRET,
    diagnostic: whopDiag,
  });
}
