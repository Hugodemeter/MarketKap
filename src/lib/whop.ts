import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/lib/auth";
import type { Offer } from "@/lib/offers";

/**
 * Paiement par Whop (prioritaire sur Stripe quand WHOP_API_KEY est configurée).
 * Variables Vercel : WHOP_API_KEY, WHOP_WEBHOOK_SECRET, et un plan Whop par formule :
 * WHOP_PLAN_PREMIUM_MENSUEL, WHOP_PLAN_PREMIUM_ANNUEL, WHOP_PLAN_VIP_MENSUEL, WHOP_PLAN_VIP_ANNUEL (identifiants plan_…).
 */
type Period = "mensuel" | "annuel";
const API = "https://api.whop.com/api/v1";
const PAIRS: [Offer["id"], Period][] = [["premium", "mensuel"], ["premium", "annuel"], ["vip", "mensuel"], ["vip", "annuel"]];
const planEnv = (o: string, p: Period) => process.env[`WHOP_PLAN_${o.toUpperCase()}_${p.toUpperCase()}`]?.trim();

export const whopEnabled = () => !!process.env.WHOP_API_KEY;
export const whopPlan = (o: Offer, p: Period) => planEnv(o.id, p);

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.WHOP_API_KEY}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Whop ${path} ${r.status} ${await r.text().catch(() => "")}`);
  return r.json() as Promise<T>;
}

/** Page de paiement Whop pour la formule : l'identifiant du compte voyage dans les métadonnées, recopiées sur l'abonnement. */
export async function whopCheckoutUrl(u: User, o: Offer, period: Period, base: string) {
  const plan = whopPlan(o, period);
  if (!plan) throw new Error(`Plan Whop manquant : WHOP_PLAN_${o.id.toUpperCase()}_${period.toUpperCase()}`);
  const c = await api<{ purchase_url: string }>("/checkout_configurations", {
    method: "POST",
    body: JSON.stringify({ mode: "payment", plan_id: plan, metadata: { userId: u.id, offer: o.id, period }, redirect_url: `${base}/abonnement/merci?whop=1` }),
  });
  return new URL(c.purchase_url, "https://whop.com").toString();
}

type Membership = {
  id: string; status: string; metadata?: Record<string, unknown> | null; variant_id?: string | null; plan_id?: string | null;
  plan?: { id?: string } | null; current_period_end?: string | number | null; manage_url?: string | null;
};

const read = async (key: string) => (await (await getDb()).select().from(schema.appSettings).where(eq(schema.appSettings.key, key)))[0]?.value ?? null;
async function write(key: string, value: string) {
  const db = await getDb();
  await db.insert(schema.appSettings).values({ key, value }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value } });
}

/** Recopie l'état d'un abonnement Whop sur le compte MarketKap (formule, statut, fin de période). */
export async function syncWhopMembership(m: Membership) {
  const meta = m.metadata ?? {};
  const userId = (typeof meta.userId === "string" && meta.userId) || (await read(`whopmem:${m.id}`));
  if (!userId) return false;
  const planId = m.variant_id ?? m.plan_id ?? m.plan?.id ?? null;
  const fromPlan = PAIRS.find(([o, p]) => planId && planEnv(o, p) === planId);
  const end = m.current_period_end;
  const db = await getDb();
  await db.update(schema.users).set({
    plan: fromPlan?.[0] ?? (typeof meta.offer === "string" ? meta.offer : null),
    planPeriod: fromPlan?.[1] ?? (typeof meta.period === "string" ? meta.period : null),
    subStatus: m.status,
    currentPeriodEnd: end ? new Date(typeof end === "number" ? end * 1000 : end) : null,
  }).where(eq(schema.users.id, userId));
  await write(`whopmem:${m.id}`, userId);
  await write(`whop:${userId}`, JSON.stringify({ membership: m.id, manage: m.manage_url ?? null }));
  return true;
}

/** Lien Whop pour gérer ou résilier l'abonnement. */
export async function whopManageUrl(u: User) {
  const raw = await read(`whop:${u.id}`);
  if (!raw) return null;
  const { membership, manage } = JSON.parse(raw) as { membership: string; manage: string | null };
  if (manage) return manage;
  const m = await api<Membership>(`/memberships/${membership}`).catch(() => null);
  return m?.manage_url ?? "https://whop.com/@me/settings/memberships/";
}
export const hasWhop = async (u: User) => !!(await read(`whop:${u.id}`));

/** Vérifie la signature d'un webhook Whop (norme Standard Webhooks, secret ws_… utilisé tel quel). */
export function verifyWhop(body: string, h: Headers) {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  const id = h.get("webhook-id"), ts = h.get("webhook-timestamp"), sig = h.get("webhook-signature");
  if (!secret || !id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = createHmac("sha256", Buffer.from(secret, "utf8")).update(`${id}.${ts}.${body}`).digest();
  return sig.split(" ").some((part) => {
    const [v, b64] = part.split(",");
    if (v !== "v1" || !b64) return false;
    const got = Buffer.from(b64, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}
