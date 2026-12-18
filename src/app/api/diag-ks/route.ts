import { NextResponse, type NextRequest } from "next/server";
import { market } from "@/lib/market";

/** TEMPORAIRE : vérifie PER prévisionnel / PEG d'un titre depuis Vercel (à retirer avant la fusion). */
export async function GET(req: NextRequest) {
  const sym = req.nextUrl.searchParams.get("sym") ?? "VRT.US";
  const ks = market.keyStats ? await market.keyStats(sym).catch((e) => ({ error: String(e) })) : null;
  const k = ks && "forwardPE" in ks ? { forwardPE: ks.forwardPE, peg: ks.peg, targetPrice: ks.targetPrice } : ks;
  return NextResponse.json({ sym, hasKey: !!process.env.ALPHAVANTAGE_API_KEY, ks: k });
}
