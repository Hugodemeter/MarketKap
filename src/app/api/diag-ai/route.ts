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
  if (q.get("models")) {
    const { getVercelOidcToken } = await import("@vercel/oidc");
    const r = await fetch("https://ai-gateway.vercel.sh/v1/models?include_availability", { headers: { Authorization: `Bearer ${await getVercelOidcToken()}` }, cache: "no-store" });
    const j = await r.json();
    const ok = (j.data ?? []).filter((m: { type?: string; model_eligibility?: { status?: string } }) => m.type === "language" && m.model_eligibility?.status === "eligible").map((m: { id: string; pricing?: unknown; tags?: unknown }) => ({ id: m.id, pricing: m.pricing, tags: m.tags }));
    return NextResponse.json({ status: r.status, ctx: j.request_context_availability, eligible: ok, sampleReason: (j.data ?? []).find((m: { id: string }) => m.id === "anthropic/claude-haiku-5.5")?.model_eligibility });
  }
  if (!sym) return NextResponse.json({ credits, ping });
  const t0 = Date.now();
  const a = await writeAnalysis(sym);
  return NextResponse.json({ credits, ms: Date.now() - t0, analysis: a });
}
