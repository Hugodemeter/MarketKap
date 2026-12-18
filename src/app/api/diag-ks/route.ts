import { NextResponse, type NextRequest } from "next/server";
import { eq, like } from "drizzle-orm";
import { market } from "@/lib/market";
import { getDb, schema } from "@/db";

/** TEMPORAIRE : vérifie PER prévisionnel / PEG d'un titre depuis Vercel (à retirer avant la fusion). */
export async function GET(req: NextRequest) {
  const sym = req.nextUrl.searchParams.get("sym") ?? "VRT.US";
  if (req.nextUrl.searchParams.get("av")) {
    const k = process.env.ALPHAVANTAGE_API_KEY ?? "";
    const s = sym.replace(/\.US$/, "");
    const r = await fetch(`https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(s)}&apikey=${k}`, { cache: "no-store" }).catch((e) => String(e));
    if (typeof r === "string") return NextResponse.json({ fetchError: r });
    const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    const db = await getDb();
    const rows = await db.select().from(schema.appSettings).where(like(schema.appSettings.key, "av%"));
    void eq;
    return NextResponse.json({
      status: r.status, keyLen: k.length, keys: j ? Object.keys(j).length : null, Symbol: j?.Symbol ?? null,
      ForwardPE: j?.ForwardPE ?? null, PEGRatio: j?.PEGRatio ?? null, AnalystTargetPrice: j?.AnalystTargetPrice ?? null,
      note: j ? String(j.Note ?? j.Information ?? j["Error Message"] ?? "").replaceAll(k, "***").slice(0, 300) : null,
      cache: rows.map((x) => ({ key: x.key, value: String(x.value).slice(0, 200) })),
    });
  }
  const ks = market.keyStats ? await market.keyStats(sym).catch((e) => ({ error: String(e) })) : null;
  const k = ks && "forwardPE" in ks ? { forwardPE: ks.forwardPE, peg: ks.peg, targetPrice: ks.targetPrice } : ks;
  return NextResponse.json({ sym, hasKey: !!process.env.ALPHAVANTAGE_API_KEY, ks: k });
}
