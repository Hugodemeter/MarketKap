import { NextResponse, type NextRequest } from "next/server";
import { market } from "@/lib/market";
import { finnhubMetric } from "@/lib/market/finnhub";

/** TEMPORAIRE : vérifie PER prévisionnel / PEG d'un titre depuis Vercel (à retirer avant la fusion). */
export async function GET(req: NextRequest) {
  const sym = req.nextUrl.searchParams.get("sym") ?? "VRT.US";
  if (req.nextUrl.searchParams.get("raw")) {
    const m = await finnhubMetric(sym.replace(/\.US$/, ""));
    const pick = m ? Object.fromEntries(Object.entries(m).filter(([k]) => /pe|peg|forward|target|eps/i.test(k))) : null;
    return NextResponse.json({ hasKey: !!(process.env.FINNHUB_API_KEY ?? process.env.FINHUB_API), count: m ? Object.keys(m).length : 0, pick });
  }
  const ks = market.keyStats ? await market.keyStats(sym).catch((e) => ({ error: String(e) })) : null;
  const k = ks && "forwardPE" in ks ? { forwardPE: ks.forwardPE, peg: ks.peg, targetPrice: ks.targetPrice } : ks;
  return NextResponse.json({ sym, hasKey: !!(process.env.FINNHUB_API_KEY ?? process.env.FINHUB_API), ks: k });
}
