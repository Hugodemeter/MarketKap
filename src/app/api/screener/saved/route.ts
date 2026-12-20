import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { isPremium } from "@/lib/billing";
import { deleteScreen, history, listSaved, saveScreen } from "@/lib/screener/store";
import { sanitize } from "@/lib/screener/fields";

export const dynamic = "force-dynamic";

async function premiumUser() {
  const u = await getUser();
  return u && isPremium(u) ? u : null;
}

/** Screeners sauvegardés et dernières recherches de l'utilisateur connecté (Premium). */
export async function GET() {
  const u = await premiumUser();
  if (!u) return NextResponse.json({ saved: [], history: [] }, { status: 403 });
  const [saved, hist] = await Promise.all([listSaved(u.id), history(u.id)]);
  return NextResponse.json({ saved, history: hist });
}

export async function POST(req: Request) {
  const u = await premiumUser();
  if (!u) return NextResponse.json({ error: "Réservé aux membres Premium" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { name?: unknown; filter?: unknown; id?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (!name) return NextResponse.json({ error: "Donnez un nom au screener." }, { status: 400 });
  const q = sanitize(body?.filter);
  if (!q.groups.length) return NextResponse.json({ error: "Ajoutez au moins un filtre." }, { status: 400 });
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : undefined;
  const r = await saveScreen(u.id, name, { groups: q.groups, ...(q.q ? { q: q.q } : {}) }, id);
  return r ? NextResponse.json(r) : NextResponse.json({ error: "Screener introuvable." }, { status: 404 });
}

export async function DELETE(req: Request) {
  const u = await premiumUser();
  if (!u) return NextResponse.json(null, { status: 403 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json(null, { status: 400 });
  await deleteScreen(u.id, id);
  return NextResponse.json({ ok: true });
}
