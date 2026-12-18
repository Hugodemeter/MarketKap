import { NextResponse, after, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { refreshScreener } from "@/lib/screener/store";

/**
 * Cron Vercel (vercel.json, chaque jour) : met à jour le screener par lots (comptes de plus de 7 jours, cours de plus de 18 h).
 * Une exécution dure au plus ~4 min 30 ; s'il reste des actions, elle se relance elle-même (production uniquement),
 * jusqu'à 60 fois par jour.
 */
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Jeton des relances internes : CRON_SECRET s'il existe, sinon dérivé de l'URL de la base (jamais exposé). */
const chainToken = () => process.env.CRON_SECRET || createHash("sha256").update(`screener:${process.env.DATABASE_URL ?? ""}`).digest("hex");

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const fromCron = process.env.CRON_SECRET ? auth === `Bearer ${process.env.CRON_SECRET}` : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!fromCron && auth !== `Bearer ${chainToken()}`) return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  const hop = Number(req.nextUrl.searchParams.get("hop") ?? 0) || 0;
  const rep = await refreshScreener(270_000);
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (rep.remaining > 0 && hop < 60 && process.env.VERCEL_ENV === "production" && host) {
    after(() => fetch(`https://${host}/api/cron/screener?hop=${hop + 1}`, { headers: { authorization: `Bearer ${chainToken()}` }, signal: AbortSignal.timeout(5000) }).catch(() => {}));
  }
  return NextResponse.json({ ...rep, hop });
}
