import { NextResponse } from "next/server";
import { gatewayCredits, makeClient, writeAnalysis } from "@/lib/ai";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Diagnostic temporaire : vérifie l'accès à l'AI Gateway et génère une analyse (sans l'enregistrer).
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const sym = q.get("sym");
  const credits = await gatewayCredits().catch((e) => String(e));
  let ping: unknown = null;
  if (q.get("ping")) {
    try {
      const c = await makeClient();
      const r = await c.messages.create({ model: q.get("ping")!, max_tokens: 50, messages: [{ role: "user", content: "Dis bonjour en 3 mots." }] });
      ping = { content: r.content, usage: r.usage };
    } catch (e) { ping = { error: e instanceof Error ? e.message : String(e) }; }
  }
  if (!sym) return NextResponse.json({ credits, ping });
  const t0 = Date.now();
  const a = await writeAnalysis(sym);
  return NextResponse.json({ credits, ms: Date.now() - t0, analysis: a });
}
