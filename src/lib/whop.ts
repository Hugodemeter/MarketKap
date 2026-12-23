import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/lib/auth";
import { PREMIUM, WELCOME, euro, type Offer } from "@/lib/offers";

/**
 * Paiement par Whop (prioritaire sur Stripe quand WHOP_API_KEY est configurée).
 * Variables Vercel obligatoires : WHOP_API_KEY, WHOP_WEBHOOK_SECRET.
 * Les 4 plans sont retrouvés tout seuls dans le compte Whop : produit dont le nom contient « VIP » → VIP, sinon Premium ;
 * facturation tous les ~30 jours → mensuel, ~365 jours → annuel. Surcharge possible par variable :
 * WHOP_PLAN_PREMIUM_MENSUEL, WHOP_PLAN_PREMIUM_ANNUEL, WHOP_PLAN_VIP_MENSUEL, WHOP_PLAN_VIP_ANNUEL (identifiants plan_…).
 */
type Period = "mensuel" | "annuel";
const API = "https://api.whop.com/api/v1";
const PAIRS: [Offer["id"], Period][] = [["premium", "mensuel"], ["premium", "annuel"], ["vip", "mensuel"], ["vip", "annuel"]];
const planEnv = (o: string, p: Period) => process.env[`WHOP_PLAN_${o.toUpperCase()}_${p.toUpperCase()}`]?.trim();

export const whopEnabled = () => !!process.env.WHOP_API_KEY;
/** Cookie qui garde la référence du paiement fait avant la création du compte. */
export const WHOP_REF_COOKIE = "mk_whop_ref";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.WHOP_API_KEY}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Whop ${path} ${r.status} ${await r.text().catch(() => "")}`);
  return r.json() as Promise<T>;
}

type Variant = { id: string; billing_type?: string | null; plan_type?: string | null; billing_period?: number | null; visibility?: string | null; created_at?: string | null; title?: string | null; trial_period_days?: number | null; renewal_price?: number | string | null; initial_price?: number | string | null; currency?: string | null; product?: { id?: string; title?: string | null } | null };
type Page = { data?: Variant[]; page_info?: { has_next_page?: boolean; end_cursor?: string } };
/** Produit Whop de chaque plan, pour savoir si un code promo limité à un produit couvre Premium mensuel. */
const planProduct: Record<string, string> = {};
let plansCache: { at: number; map: Record<string, string>; programme: ProgrammePlan } | null = null;

/** Lien Whop « programme » : Premium mensuel avec un long essai gratuit (carte enregistrée, puis prélèvement chaque mois). */
export type ProgrammePlan = { state: "ok"; id: string; days: number } | { state: "absent" | "essai" | "prix" | "inconnu" };
const PROGRAMME_MIN_DAYS = 150;
/** Dernier plan programme reconnu : Whop peut masquer la durée d'essai à qui l'a déjà utilisée, on ne doit pas le confondre avec le Premium normal. */
const PROGRAMME_PLAN_KEY = "programme:plan";

function readProgramme(v: Variant | undefined, days: number): ProgrammePlan {
  if (!v) return { state: "absent" };
  if (days < PROGRAMME_MIN_DAYS) return { state: "essai" };
  const wrongPrice = (v.renewal_price != null && Number(v.renewal_price) !== PREMIUM.monthly) || Number(v.initial_price ?? 0) > 0 || (!!v.currency && v.currency.toLowerCase() !== "eur");
  return wrongPrice ? { state: "prix" } : { state: "ok", id: v.id, days };
}
/** Dernier diagnostic (affiché par /api/whop/plans) : compte, plans vus, erreur éventuelle. */
export let whopDiag: { at?: string; account?: string; source?: string; seen?: { id: string; produit: string; type: string; jours: number | null; visibilite: string }[]; erreur?: string } = {};

async function listAll(path: string): Promise<Variant[]> {
  const all: Variant[] = [];
  let after = "";
  for (let i = 0; i < 5; i++) {
    const page = await api<Page>(`${path}&first=100${after ? `&after=${encodeURIComponent(after)}` : ""}`);
    all.push(...(page.data ?? []));
    if (!page.page_info?.has_next_page || !page.page_info.end_cursor) break;
    after = page.page_info.end_cursor;
  }
  return all;
}

let programmePlan: ProgrammePlan = { state: "inconnu" };
/** Plans Whop par formule (« premium_mensuel » → plan_…), lus dans le compte Whop et gardés 10 minutes. */
export async function whopPlans(fresh = false): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  if (!fresh && plansCache && Date.now() - plansCache.at < 600_000) { Object.assign(map, plansCache.map); programmePlan = plansCache.programme; }
  else {
    const diag: typeof whopDiag = { at: new Date().toISOString() };
    const errs: string[] = [];
    try {
      let account = process.env.WHOP_ACCOUNT_ID?.trim() || "";
      if (!account) {
        try { account = (await api<{ id: string }>("/accounts/me")).id; } catch (e) { errs.push(String((e as Error).message)); }
      }
      if (!account) {
        try { account = (await api<{ id: string }>("/companies/me")).id; } catch (e) { errs.push(String((e as Error).message)); }
      }
      diag.account = account || undefined;
      let all: Variant[] = [];
      if (account) {
        const a = encodeURIComponent(account);
        for (const [src, path] of [["variants", `/variants?account_id=${a}`], ["plans", `/plans?company_id=${a}`]] as const) {
          try { all = await listAll(path); diag.source = src; if (all.length) break; } catch (e) { errs.push(String((e as Error).message)); }
        }
      }
      // Le lien du programme ne sert jamais aux offres normales, sinon tout le monde aurait la période offerte.
      const saved = JSON.parse((await read(PROGRAMME_PLAN_KEY)) ?? "null") as { id: string; days: number } | null;
      const special = (v: Variant) => (v.trial_period_days ?? 0) >= PROGRAMME_MIN_DAYS || /programme/i.test(v.title ?? "") || v.id === saved?.id;
      const daysOf = (v: Variant) => v.trial_period_days ?? (v.id === saved?.id ? saved.days : 0);
      // Le diagnostic est public : le lien du programme n'y figure pas.
      diag.seen = all.filter((v) => !special(v)).map((v) => ({ id: v.id, produit: v.product?.title ?? "?", type: v.billing_type ?? v.plan_type ?? "?", jours: v.billing_period ?? null, visibilite: v.visibility ?? "?" }));
      // Du plus ancien au plus récent : en cas de doublon, le plan le plus récent l'emporte.
      // Un plan avec essai gratuit passe avant, pour ne jamais remplacer un plan normal.
      const trial = (v: Variant) => ((v.trial_period_days ?? 0) > 0 ? 0 : 1);
      all.sort((a, b) => trial(a) - trial(b) || String(a.created_at).localeCompare(String(b.created_at)));
      for (const v of all) {
        if (v.product?.id) planProduct[v.id] = v.product.id;
        if (special(v)) continue;
        const type = v.billing_type ?? v.plan_type;
        if (type !== "renewal" || !v.billing_period || v.visibility === "archived") continue;
        const offer = /vip/i.test(v.product?.title ?? "") ? "vip" : "premium";
        const period = v.billing_period >= 300 ? "annuel" : v.billing_period >= 25 && v.billing_period <= 35 ? "mensuel" : null;
        if (period) map[`${offer}_${period}`] = v.id;
      }
      const candidates = all.filter((v) => special(v) && v.visibility !== "archived" && (v.billing_type ?? v.plan_type) === "renewal"
        && !/vip/i.test(v.product?.title ?? "") && (v.billing_period ?? 0) >= 25 && (v.billing_period ?? 0) <= 35);
      const found = candidates.map((v) => readProgramme(v, daysOf(v)));
      programmePlan = !all.length ? { state: "inconnu" } : found.findLast((p) => p.state === "ok") ?? found.at(-1) ?? { state: "absent" };
      if (programmePlan.state === "ok" && (programmePlan.id !== saved?.id || programmePlan.days !== saved.days)) {
        await write(PROGRAMME_PLAN_KEY, JSON.stringify({ id: programmePlan.id, days: programmePlan.days }));
      }
      if (all.length) plansCache = { at: Date.now(), map: { ...map }, programme: programmePlan };
    } catch (e) {
      errs.push(String((e as Error).message));
    }
    if (errs.length) diag.erreur = errs.join(" | ").slice(0, 1500);
    whopDiag = diag;
    console.log("Whop plans", JSON.stringify({ ...diag, map }));
  }
  for (const [o, p] of PAIRS) { const env = planEnv(o, p); if (env) map[`${o}_${p}`] = env; }
  return map;
}
export const whopPlan = async (o: Offer, p: Period) => (await whopPlans())[`${o.id}_${p}`];

/** Code d'accès des clients du programme, choisi dans /admin (jamais dans le code source : le dépôt et les pages publiques ne le montrent pas). */
const PROGRAMME_CODE_KEY = "programme:code";
const usedKey = (userId: string) => `programme:client:${userId}`;
export const normalizeCode = (c: unknown) => (typeof c === "string" ? c.trim().toUpperCase() : "");
export const programmeCode = async () => (await read(PROGRAMME_CODE_KEY)) || null;
export const saveProgrammeCode = (code: string) => write(PROGRAMME_CODE_KEY, normalizeCode(code));
/** État du lien Whop du programme (relu dans Whop si `fresh`). */
export async function whopProgramme(fresh = false) {
  await whopPlans(fresh);
  return programmePlan;
}
/** Lien d'accès au Discord (page de l'app Discord dans Whop), choisi dans /admin ; sinon la variable COMMUNITY_DISCORD_URL. */
const DISCORD_KEY = "community:discord";
export const communityDiscordUrl = async () => (await read(DISCORD_KEY)) || process.env.COMMUNITY_DISCORD_URL || "";
export const saveCommunityDiscordUrl = (url: string) => write(DISCORD_KEY, url);
/** Nombre de comptes qui ont profité des mois offerts. */
export const programmeCount = async () =>
  (await (await getDb()).select({ key: schema.appSettings.key }).from(schema.appSettings).where(like(schema.appSettings.key, "programme:client:%"))).length;

/** Vérifie un code programme. « invalide », « deja » (déjà utilisé par ce compte), « indispo » (lien Whop absent ou mal réglé) ou le plan à utiliser. */
export async function checkProgramme(code: string, userId?: string): Promise<{ id: string; days: number } | "invalide" | "deja" | "indispo"> {
  const expected = await programmeCode();
  if (!expected || normalizeCode(code) !== expected) return "invalide";
  if (userId && (await read(usedKey(userId)))) return "deja";
  const p = await whopProgramme();
  return p.state === "ok" ? p : "indispo";
}

type Promo = {
  code?: string | null; amount_off?: number | null; promo_type?: string | null; duration?: string | null; promo_duration_months?: number | null;
  product?: { id: string } | null; new_users_only?: boolean; churned_users_only?: boolean; existing_memberships_only?: boolean;
  unlimited_stock?: boolean; stock?: number | null; uses?: number | null; expires_at?: string | null;
};
type PromoState = "ok" | "absent" | "inconnu" | "refuse";
let promoCache: { at: number; state: PromoState } | null = null;
/** Ce qui ne correspond pas à l'offre annoncée dans le code trouvé (vide si tout va bien). Affiché par /api/whop/plans, sans le nom du code. */
export let whopPromoIssues: string[] = [];

/** Écarts entre le code Whop et l'offre annoncée : -50 % sur le premier paiement seulement, valable sur Premium mensuel. */
function promoIssues(p: Promo, productId?: string) {
  const off = p.amount_off ?? 0;
  const pct = Math.round(off <= 1 ? off * 100 : off);
  const bad: string[] = [];
  if (p.promo_type !== "percentage") bad.push("la remise est un montant fixe, pas un pourcentage");
  else if (pct !== WELCOME.percent) bad.push(`la remise est de ${pct} %, pas ${WELCOME.percent} %`);
  if (p.duration !== "once" && !(p.duration === "repeating" && p.promo_duration_months === 1)) bad.push(`durée « ${p.duration}${p.promo_duration_months ? `, ${p.promo_duration_months} mois` : ""} », pas le premier mois seulement`);
  if (p.product && productId && p.product.id !== productId) bad.push("réservé à un autre produit que Premium mensuel");
  if (p.churned_users_only || p.existing_memberships_only) bad.push("réservé à d'anciens ou actuels abonnés");
  if (p.unlimited_stock === false && (p.stock ?? 0) <= 0) bad.push("plus d'utilisations disponibles");
  if (p.expires_at && new Date(p.expires_at).getTime() <= Date.now()) bad.push("expiré");
  return bad;
}

let promosCache: { at: number; list: Promo[] } | null = null;
/** Codes promo actifs du compte Whop, gardés une minute. Échoue si la clé n'a pas le droit de les lire. */
async function activePromos(fresh = false) {
  if (!fresh && promosCache && Date.now() - promosCache.at < 60_000) return promosCache.list;
  const account = process.env.WHOP_ACCOUNT_ID?.trim() || (await api<{ id: string }>("/accounts/me")).id;
  const { data = [] } = await api<{ data?: Promo[] }>(`/promo_codes?account_id=${encodeURIComponent(account)}&status=active&first=100`);
  promosCache = { at: Date.now(), list: data };
  return data;
}

/** Whop accepte-t-il vraiment ce code sur ce plan ? La liste des codes ne dit pas à quels plans ils sont limités :
 * on ouvre donc une session de paiement comme le fait le formulaire (sans clé, rien n'est débité) et on regarde si elle est refusée. */
async function promoAccepted(planId: string, code: string) {
  const back = "https://marketkap.io/abonnement/compte";
  const c = await api<{ id: string }>("/checkout_configurations", { method: "POST", body: JSON.stringify({ mode: "payment", variant_id: planId, redirect_url: back }) });
  const r = await fetch(`${API}/checkout_sessions`, {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
    body: JSON.stringify({ checkout_configuration: c.id, return_url: back, promo_code: code }),
  });
  if (r.ok) return true;
  const msg = await r.text().catch(() => "");
  if (r.status === 400 && /promo/i.test(msg)) return false;
  throw new Error(`Whop /checkout_sessions ${r.status} ${msg.slice(0, 200)}`);
}

/** `first` calcule le premier paiement remisé ; `times` : nombre de paiements remisés (absent : tous). */
export type Coupon = { code: string; label?: string; keys: string[]; times?: number; first?: (price: number) => number };
const couponCache = new Map<string, { at: number; coupon: Coupon | null }>();
/** Code promo tapé par le client. `label` décrit la remise ; `keys` liste les formules où Whop l'accepte (« premium_mensuel »…).
 * null : code inconnu, expiré ou refusé partout. Sans `label` : vérification impossible, le formulaire Whop tranchera. */
export async function whopPromo(raw: string): Promise<Coupon | null> {
  const code = normalizeCode(raw);
  const all = PAIRS.map(([o, p]) => `${o}_${p}`);
  const hit = couponCache.get(code);
  if (hit && Date.now() - hit.at < 60_000) return hit.coupon;
  let coupon: Coupon | null = null;
  try {
    const p = (await activePromos()).find((x) => x.code?.toUpperCase() === code);
    if (p) {
      const plans = await whopPlans();
      const ok = await Promise.all(all.map((k) => (plans[k] ? promoAccepted(plans[k], code) : false)));
      const keys = all.filter((_, i) => ok[i]);
      const off = p.amount_off ?? 0;
      const label = p.promo_type === "percentage" ? `-${Math.round(off <= 1 ? off * 100 : off)}\u00a0%` : `-${euro(off)}`;
      const months = p.promo_duration_months ?? 0;
      const once = p.duration === "once" || months === 1;
      const pct = off <= 1 ? off : off / 100;
      const first = (price: number) => Math.max(0, Math.floor((p.promo_type === "percentage" ? price * (1 - pct) : price - off) * 100 + 1e-6) / 100);
      if (keys.length) coupon = { code, label, keys, times: once ? 1 : p.duration === "repeating" && months ? months : undefined, first };
    }
  } catch (e) {
    console.error("Whop promo", (e as Error).message);
    return { code, keys: all };
  }
  if (couponCache.size > 200) couponCache.clear();
  couponCache.set(code, { at: Date.now(), coupon });
  return coupon;
}

/** Le code de bienvenue existe-t-il dans Whop, actif, avec la remise annoncée ? On n'annonce la remise au paiement que sur « ok ».
 * « refuse » : les réglages sont bons, mais Whop rejette le code sur ce plan.
 * « inconnu » : code illisible (droit manquant) ou réglé autrement que l'offre ; il est quand même transmis au formulaire, qui affiche le vrai montant. */
export async function whopWelcomePromo(fresh = false): Promise<PromoState> {
  if (!fresh && promoCache && Date.now() - promoCache.at < 300_000) return promoCache.state;
  let state: PromoState = "inconnu";
  whopPromoIssues = [];
  try {
    const plan = await whopPlan(PREMIUM, "mensuel");
    const found = (await activePromos(fresh)).filter((p) => p.code?.toUpperCase() === WELCOME.code).map((p) => promoIssues(p, plan && planProduct[plan]));
    state = !found.length ? "absent" : found.some((i) => !i.length) ? "ok" : "inconnu";
    if (state === "inconnu") whopPromoIssues = found[0];
    if (state === "ok" && plan && !(await promoAccepted(plan, WELCOME.code))) {
      state = "refuse";
      whopPromoIssues = ["Whop refuse ce code sur Premium mensuel : vérifier à quels plans il est limité"];
    }
  } catch (e) {
    console.error("Whop promo", (e as Error).message);
    whopPromoIssues = ["codes promo illisibles"];
  }
  promoCache = { at: Date.now(), state };
  return state;
}

/** Paiement Whop intégré à l'app : crée la configuration (l'identifiant du compte voyage dans les métadonnées, recopiées sur l'abonnement)
 * et renvoie la page interne /abonnement/payer qui affiche le formulaire de carte Whop sans quitter le site. */
export async function whopCheckoutUrl(u: User, o: Offer, period: Period, base: string) {
  const plan = await whopPlan(o, period);
  if (!plan) throw new Error(`Plan Whop introuvable pour ${o.id} ${period}`);
  const c = await api<{ id: string }>("/checkout_configurations", {
    method: "POST",
    body: JSON.stringify({ mode: "payment", variant_id: plan, metadata: { userId: u.id, offer: o.id, period }, redirect_url: `${base}/abonnement/merci?whop=1` }),
  });
  return `${base}/abonnement/payer?ch=${encodeURIComponent(c.id)}&offre=${o.id}&periode=${period}`;
}

/** Tunnel : configuration de paiement Whop pour une formule, avec une référence qui relie ensuite le paiement au compte
 * (créé après le paiement). Renvoie l'identifiant ch_… que le formulaire intégré utilise. */
export async function whopCreateCheckout(o: Offer, period: Period, ref: string, base: string, userId?: string, programmePlanId?: string) {
  const plan = programmePlanId ?? (await whopPlan(o, period));
  if (!plan) throw new Error(`Plan Whop introuvable pour ${o.id} ${period}`);
  const metadata: Record<string, string> = { ref, offer: o.id, period };
  if (userId) metadata.userId = userId;
  if (programmePlanId) metadata.programme = "1";
  const c = await api<{ id: string }>("/checkout_configurations", {
    method: "POST",
    body: JSON.stringify({ mode: "payment", variant_id: plan, metadata, redirect_url: `${base}/abonnement/compte?ref=${encodeURIComponent(ref)}` }),
  });
  return c.id;
}

type Membership = {
  id: string; status: string; metadata?: Record<string, unknown> | null; variant_id?: string | null; plan_id?: string | null;
  plan?: { id?: string } | null; current_period_end?: string | number | null; manage_url?: string | null;
  email?: string | null; user?: { email?: string | null } | null;
};
const endOf = (m: Membership) => (m.current_period_end ? new Date(typeof m.current_period_end === "number" ? m.current_period_end * 1000 : m.current_period_end) : null);
const emailOf = (m: Membership) => (m.user?.email ?? m.email ?? "").trim().toLowerCase() || null;

const read = async (key: string) => (await (await getDb()).select().from(schema.appSettings).where(eq(schema.appSettings.key, key)))[0]?.value ?? null;
async function write(key: string, value: string) {
  const db = await getDb();
  await db.insert(schema.appSettings).values({ key, value }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value } });
}

/** Recopie l'état d'un abonnement Whop sur le compte MarketKap (formule, statut, fin de période). */
export async function syncWhopMembership(m: Membership) {
  const meta = m.metadata ?? {};
  const ref = typeof meta.ref === "string" ? meta.ref : null;
  const userId = (typeof meta.userId === "string" && meta.userId) || (await read(`whopmem:${m.id}`)) || (ref ? await read(`whopclaim:${ref}`) : null);
  if (!userId) {
    // Paiement fait avant la création du compte : on garde l'abonnement de côté, retrouvé ensuite par la référence ou l'e-mail.
    if (ref) {
      await write(`whopref:${ref}`, JSON.stringify(m));
      const email = emailOf(m);
      if (email) await write(`whopemail:${email}`, ref);
    }
    return false;
  }
  const planId = m.variant_id ?? m.plan_id ?? m.plan?.id ?? null;
  const plans = planId ? await whopPlans() : {};
  const fromPlan = PAIRS.find(([o, p]) => planId && plans[`${o}_${p}`] === planId);
  const db = await getDb();
  await db.update(schema.users).set({
    plan: fromPlan?.[0] ?? (typeof meta.offer === "string" ? meta.offer : null),
    planPeriod: fromPlan?.[1] ?? (typeof meta.period === "string" ? meta.period : null),
    subStatus: m.status,
    currentPeriodEnd: endOf(m),
  }).where(eq(schema.users.id, userId));
  await write(`whopmem:${m.id}`, userId);
  if (meta.programme) await write(usedKey(userId), m.id);
  await write(`whop:${userId}`, JSON.stringify({ membership: m.id, manage: m.manage_url ?? null }));
  return true;
}

/** Infos d'un paiement fait sans compte (e-mail, formule, statut), ou null s'il n'est pas encore arrivé. */
export async function whopRefInfo(ref: string) {
  const raw = await read(`whopref:${ref}`);
  if (!raw) return null;
  const m = JSON.parse(raw) as Membership;
  const meta = m.metadata ?? {};
  return { email: emailOf(m), offer: typeof meta.offer === "string" ? meta.offer : null, period: typeof meta.period === "string" ? meta.period : null, status: m.status, end: endOf(m) };
}

/** Relie un paiement (référence du tunnel) à un compte : tout de suite s'il est arrivé, sinon dès que Whop le confirme. */
export async function claimWhopRef(ref: string, userId: string) {
  await write(`whopclaim:${ref}`, userId);
  const raw = await read(`whopref:${ref}`);
  if (!raw) return false;
  const m = JSON.parse(raw) as Membership;
  return syncWhopMembership({ ...m, metadata: { ...(m.metadata ?? {}), userId } });
}

/** À la création d'un compte ou à la connexion : rattache un paiement Whop fait plus tôt avec le même e-mail. */
export async function claimWhopByEmail(email: string, userId: string) {
  if (!whopEnabled()) return false;
  const ref = await read(`whopemail:${email.trim().toLowerCase()}`);
  return ref ? claimWhopRef(ref, userId) : false;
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
