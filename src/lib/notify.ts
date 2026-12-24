import "server-only";
import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { usdPrices } from "@/lib/market/rates";
import type { LiveTrade } from "@/db/schema";
import { isPremium } from "@/lib/billing";
import type { User } from "@/lib/auth";

/**
 * Alertes « Notre portefeuille » quand l'app est fermée :
 * - notification push (Web Push, clés VAPID générées et gardées en base au premier usage : rien à configurer) ;
 * - e-mail via Resend si RESEND_API_KEY et EMAIL_FROM sont définis (sinon, pas d'e-mail).
 */

let vapid: { publicKey: string; privateKey: string } | null = null;
export async function vapidKeys() {
  if (vapid) return vapid;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return (vapid = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY });
  const db = await getDb();
  const read = async () => (await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "vapid")))[0];
  let row = await read();
  if (!row) {
    await db.insert(schema.appSettings).values({ key: "vapid", value: JSON.stringify(webpush.generateVAPIDKeys()) }).onConflictDoNothing();
    row = await read();
  }
  return (vapid = JSON.parse(row!.value));
}

export const emailEnabled = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

const fmt = (v: number, c: string) => { try { return new Intl.NumberFormat("fr-FR", { style: "currency", currency: c }).format(v); } catch { return `${v} ${c}`; } };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Clients Premium à prévenir (hors auteur du mouvement). */
async function recipients(authorId: string | null) {
  const db = await getDb();
  const rows = await db.select({
    id: schema.users.id, email: schema.users.email, name: schema.users.name, plan: schema.users.plan, planPeriod: schema.users.planPeriod,
    subStatus: schema.users.subStatus, stripeCustomerId: schema.users.stripeCustomerId, currentPeriodEnd: schema.users.currentPeriodEnd,
    premiumGranted: schema.users.premiumGranted, phone: schema.users.phone, liveEmail: schema.users.liveEmail, scaleMember: schema.users.scaleMember,
    stripeSubscriptionId: schema.users.stripeSubscriptionId, createdAt: schema.users.createdAt,
  }).from(schema.users);
  return rows.filter((u) => u.id !== authorId && isPremium(u as User));
}

export async function notifyLiveTrade(trade: LiveTrade, base: string) {
  const [t] = await usdPrices([trade]); // prix de l'action en dollars, comme dans l'app
  const users = await recipients(t.authorId).catch(() => []);
  if (!users.length) return { push: 0, email: 0 };
  const verb = t.side === "buy" ? "Achat" : "Vente";
  const title = `${verb} : ${t.name}`;
  const body = `Nouveau mouvement dans notre portefeuille à ${fmt(t.price, t.currency)}.${t.note ? " " + t.note.slice(0, 120) : ""}`;
  const url = `${base}/stock-picks?vue=alertes`;
  const [push, email] = await Promise.all([sendPush(users.map((u) => u.id), { title, body, url, tag: t.id }), sendEmails(users.filter((u) => u.liveEmail), t, url)]);
  return { push, email };
}

async function sendPush(userIds: string[], payload: { title: string; body: string; url: string; tag: string }) {
  const db = await getDb();
  const subs = await db.select().from(schema.pushSubs).where(inArray(schema.pushSubs.userId, userIds)).catch(() => []);
  if (!subs.length) return 0;
  const k = await vapidKeys();
  const contact = process.env.EMAIL_FROM?.match(/<([^>]+)>/)?.[1] ?? process.env.EMAIL_FROM ?? "alertes@marketkap.app";
  webpush.setVapidDetails(`mailto:${contact}`, k.publicKey, k.privateKey);
  let ok = 0;
  const gone: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: "high" });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.id); // abonnement expiré ou retiré
    }
  }));
  if (gone.length) await db.delete(schema.pushSubs).where(inArray(schema.pushSubs.id, gone)).catch(() => {});
  return ok;
}

async function sendEmails(users: { email: string; name: string }[], t: LiveTrade, url: string) {
  if (!emailEnabled() || !users.length) return 0;
  const verb = t.side === "buy" ? "Achat" : "Vente";
  const html = (name: string) => `<!doctype html><html><body style="margin:0;background:#f6f6f4;font-family:Inter,Arial,sans-serif;color:#161616">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 18px;font-weight:800;font-size:18px">Market<span style="background:#ececec;padding:0 4px;border-radius:4px">Kap</span></p>
<div style="background:#fff;border:1px solid #e8e8e4;border-radius:16px;padding:22px">
<p style="margin:0 0 6px;font-size:13px;color:#6b6b66">Notre portefeuille · en direct</p>
<p style="margin:0 0 14px;font-size:20px;font-weight:700"><span style="display:inline-block;font-size:12px;padding:3px 10px;border-radius:999px;vertical-align:middle;margin-right:8px;${t.side === "buy" ? "background:#ececec;color:#161616" : "background:#161616;color:#fff"}">${verb}</span>${esc(t.name)}</p>
<p style="margin:0 0 14px;font-size:15px">Bonjour ${esc(name.split(" ")[0] || "")}, nous venons de passer un ${verb.toLowerCase()} sur ${esc(t.name)} à ${esc(fmt(t.price, t.currency))}.</p>
${t.note ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;border-left:3px solid #ececec;padding-left:12px">${esc(t.note)}</p>` : ""}
<a href="${url}" style="display:inline-block;background:#161616;color:#fff;text-decoration:none;padding:11px 18px;border-radius:999px;font-weight:600;font-size:14px">Voir notre portefeuille</a>
</div>
<p style="font-size:12px;color:#8a8a84;line-height:1.5;margin:16px 4px 0">Information sur notre propre portefeuille, pas un conseil en investissement personnalisé. Investir comporte un risque de perte en capital.<br>Vous recevez cet e-mail en tant que membre Premium. <a href="${new URL("/parametres", url).href}" style="color:#8a8a84">Gérer mes alertes</a></p>
</div></body></html>`;
  let sent = 0;
  // Un e-mail par destinataire (jamais d'adresses visibles entre clients), par lots de 100.
  for (let i = 0; i < users.length; i += 100) {
    const batch = users.slice(i, i + 100).map((u) => ({ from: process.env.EMAIL_FROM, to: [u.email], subject: `${verb} : ${t.name} · Notre portefeuille`, html: html(u.name) }));
    try {
      const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(batch), signal: AbortSignal.timeout(15000) });
      if (r.ok) sent += batch.length;
    } catch { /* on n'empêche jamais la publication du mouvement */ }
  }
  return sent;
}
