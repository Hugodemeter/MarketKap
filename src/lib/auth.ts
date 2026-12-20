import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";

const COOKIE = "boussole_session";
const TTL_DAYS = 30;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_DAYS * 86400_000);
  const db = await getDb();
  await db.insert(schema.sessions).values({ id: hash(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: expiresAt });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.id, hash(token)));
  }
  jar.delete(COOKIE);
}

export type User = {
  id: string; email: string; name: string;
  plan: string | null; planPeriod: string | null; subStatus: string | null;
  stripeCustomerId: string | null; currentPeriodEnd: Date | null; premiumGranted: boolean; phone: string | null; scaleMember: boolean;
  stripeSubscriptionId: string | null; createdAt: Date;
};

export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({
      id: schema.users.id, email: schema.users.email, name: schema.users.name,
      plan: schema.users.plan, planPeriod: schema.users.planPeriod, subStatus: schema.users.subStatus,
      stripeCustomerId: schema.users.stripeCustomerId, currentPeriodEnd: schema.users.currentPeriodEnd,
      premiumGranted: schema.users.premiumGranted, phone: schema.users.phone, scaleMember: schema.users.scaleMember,
      stripeSubscriptionId: schema.users.stripeSubscriptionId, createdAt: schema.users.createdAt,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, hash(token)), gt(schema.sessions.expiresAt, new Date())));
  return row ?? null;
});

export async function requireUser() {
  const u = await getUser();
  if (!u) redirect("/connexion");
  return u;
}
