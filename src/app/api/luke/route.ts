import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { isPremium } from "@/lib/billing";
import { askLuke, type LukeMsg } from "@/lib/luke";

export const maxDuration = 60;

/** Ask Luke : réponse de l'assistant IA pour un membre Premium ou VIP. */
export async function POST(req: NextRequest) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: "Connecte-toi pour parler à Luke." }, { status: 401 });
  if (!isPremium(u)) return NextResponse.json({ error: "Ask Luke est réservé aux membres Premium et VIP." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { messages?: LukeMsg[] } | null;
  const msgs = (body?.messages ?? []).filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string");
  try {
    return NextResponse.json(await askLuke(u, msgs));
  } catch (e) {
    console.error("Ask Luke", e);
    return NextResponse.json({ error: "Luke est momentanément indisponible. Réessaie dans un instant." }, { status: 502 });
  }
}
