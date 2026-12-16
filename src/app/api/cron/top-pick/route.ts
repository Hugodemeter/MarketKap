import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { pickWeekly } from "@/lib/toppick";

/** Cron Vercel (vercel.json) : chaque lundi, nouveau Top Pick de la semaine. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const ok = secret ? req.headers.get("authorization") === `Bearer ${secret}` : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!ok) return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  const row = await pickWeekly();
  revalidatePath("/tableau-de-bord");
  revalidatePath("/explorer");
  return NextResponse.json({ ok: !!row, symbol: row?.symbol ?? null });
}
