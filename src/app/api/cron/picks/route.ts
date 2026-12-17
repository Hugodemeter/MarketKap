import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { pickWeekly } from "@/lib/toppick";
import { pickDaily, refreshAnalysis, staleAnalyses } from "@/lib/picks";

/** Cron Vercel (vercel.json) : chaque matin à 9 h (Dubaï), nouveau stock pick du jour ; le lundi, aussi le Top Pick de la semaine. */
// Rédaction par l'IA : laisser jusqu'à 5 minutes.
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const ok = secret ? req.headers.get("authorization") === `Bearer ${secret}` : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!ok) return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  const daily = await pickDaily();
  const monday = new Date(Date.now() + 4 * 3600_000).getUTCDay() === 1;
  const weekly = monday || req.nextUrl.searchParams.has("semaine") ? await pickWeekly() : null;
  // Réécrit au passage une analyse ancienne (conviction + recherche web), dans la limite du temps restant.
  for (const { id } of await staleAnalyses(1).catch(() => [])) await refreshAnalysis(id).catch(() => false);
  for (const p of ["/tableau-de-bord", "/explorer", "/stock-picks"]) revalidatePath(p);
  return NextResponse.json({ ok: !!daily, daily: daily?.symbol ?? null, weekly: weekly?.symbol ?? null });
}
