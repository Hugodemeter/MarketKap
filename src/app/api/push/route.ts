import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { isPremium } from "@/lib/billing";
import { getDb, schema } from "@/db";
import { vapidKeys } from "@/lib/notify";

export const dynamic = "force-dynamic";

const Sub = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }) });

async function premiumUser() {
  const u = await getUser();
  return u && isPremium(u) ? u : null;
}

/** Clé publique VAPID pour s'abonner aux alertes push (Premium). */
export async function GET() {
  if (!(await premiumUser())) return NextResponse.json(null, { status: 403 });
  return NextResponse.json({ key: (await vapidKeys()).publicKey });
}

/** Enregistre l'abonnement push de cet appareil. */
export async function POST(req: Request) {
  const u = await premiumUser();
  if (!u) return NextResponse.json(null, { status: 403 });
  const p = Sub.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json(null, { status: 400 });
  const db = await getDb();
  await db.insert(schema.pushSubs).values({ userId: u.id, endpoint: p.data.endpoint, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth })
    .onConflictDoUpdate({ target: schema.pushSubs.endpoint, set: { userId: u.id, p256dh: p.data.keys.p256dh, auth: p.data.keys.auth } });
  return NextResponse.json({ ok: true });
}

/** Retire l'abonnement push de cet appareil. */
export async function DELETE(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json(null, { status: 401 });
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (endpoint) {
    const db = await getDb();
    await db.delete(schema.pushSubs).where(and(eq(schema.pushSubs.endpoint, endpoint), eq(schema.pushSubs.userId, u.id)));
  }
  return NextResponse.json({ ok: true });
}
