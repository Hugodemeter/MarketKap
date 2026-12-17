import { NextResponse } from "next/server";
import { gatewayCredits, writeAnalysis } from "@/lib/ai";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Diagnostic temporaire : vérifie l'accès à l'AI Gateway et génère une analyse (sans l'enregistrer).
export async function GET(req: Request) {
  const sym = new URL(req.url).searchParams.get("sym");
  const credits = await gatewayCredits().catch((e) => String(e));
  if (!sym) return NextResponse.json({ credits });
  const t0 = Date.now();
  const a = await writeAnalysis(sym);
  return NextResponse.json({ credits, ms: Date.now() - t0, analysis: a });
}
