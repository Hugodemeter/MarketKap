import "server-only";
import Stripe from "stripe";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getUser, type User } from "@/lib/auth";
import { isAdvisor } from "@/lib/roles";
import { OFFERS, WELCOME, type Offer } from "@/lib/offers";
import { whopCheckoutUrl, whopEnabled, whopManageUrl } from "@/lib/whop";

export type Period = "mensuel" | "annuel";
const ACTIVE = new Set(["active", "trialing", "past_due"]);

/** Le paiement n'est exigé que lorsque la clé Stripe est configurée (sinon l'app reste ouverte, pour les tests). */
/** Nom du prestataire affiché aux clients. */
export const payProvider = () => (whopEnabled() ? "Whop" : "Stripe");
export const billingEnabled = () => !!process.env.STRIPE_SECRET_KEY || whopEnabled();

let client: Stripe | null = null;
export function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY manquante");
  return (client ??= new Stripe(process.env.STRIPE_SECRET_KEY));
}

export const findOffer = (id: unknown) => OFFERS.find((o) => o.id === id);
/** Mensuel par défaut, annuel sur demande (?periode=annuel). */
export const asPeriod = (p?: unknown): Period => (p === "annuel" ? "annuel" : "mensuel");
/** Montant facturé en euros pour une offre et une période. */
export const amountOf = (o: Offer, period: Period) => (period === "annuel" ? o.yearly : o.monthly);

/** Abonnement Stripe en cours (hors accès conseiller). */
export const subscribed = (u: User | null) => !!u?.subStatus && ACTIVE.has(u.subStatus);

/** Fonctionnalités Premium : conseiller (ADVISOR_EMAILS), Premium offert par l'admin, ou abonnement actif. */
export const isPremium = (u: User | null) => !!u && (isAdvisor(u) || u.premiumGranted || subscribed(u));
/** Fonctionnalités VIP (Ask Luke…) : conseiller, ou abonnement VIP actif (Hugo 21/12). Le Premium offert ne suffit pas. */
export const isVip = (u: User | null) => !!u && (isAdvisor(u) || (u.plan === "vip" && subscribed(u)));
/** @deprecated ancien nom */
export const hasAccess = isPremium;

/** Pages de l'application : le compte gratuit suffit. */
export async function requireMember() {
  const u = await getUser();
  if (!u) redirect("/connexion");
  return u;
}

export async function baseUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const priceCache = new Map<string, string>();

/** Prix Stripe de la formule, retrouvé par sa clé (mk_<formule>_<période>) ou créé au premier usage. */
async function priceId(o: Offer, period: Period) {
  // Le montant fait partie de la clé : un changement de prix crée un nouveau prix Stripe (les prix Stripe sont immuables).
  const key = `mk_${o.id}_${period}_${Math.round(amountOf(o, period) * 100)}`;
  const hit = priceCache.get(key);
  if (hit) return hit;
  const s = stripe();
  const found = await s.prices.list({ lookup_keys: [key], active: true, limit: 1 });
  let id = found.data[0]?.id;
  if (!id) {
    const products = await s.products.search({ query: `metadata['mk_offer']:'${o.id}'` }).catch(() => null);
    const product = products?.data[0] ?? (await s.products.create({ name: `MarketKap ${o.name}`, metadata: { mk_offer: o.id } }));
    const price = await s.prices.create({
      product: product.id, currency: "eur", lookup_key: key,
      unit_amount: Math.round(amountOf(o, period) * 100),
      recurring: { interval: period === "annuel" ? "year" : "month" },
    });
    id = price.id;
  }
  priceCache.set(key, id);
  return id;
}

/** Nouveau compte (moins de WELCOME.days jours) jamais abonné : a droit à -50 % sur son premier mois de Premium mensuel. */
export const welcomeEligible = (u: User) => !u.stripeSubscriptionId && !u.subStatus && Date.now() - new Date(u.createdAt).getTime() < WELCOME.days * 86400_000;

/** Coupon Stripe « -50 % une fois », retrouvé par son identifiant ou créé au premier usage. */
async function welcomeCoupon() {
  const id = `mk_bienvenue_${WELCOME.percent}`;
  const s = stripe();
  try { return (await s.coupons.retrieve(id)).id; }
  catch { return (await s.coupons.create({ id, percent_off: WELCOME.percent, duration: "once", name: `Bienvenue -${WELCOME.percent} % le 1er mois` })).id; }
}

/** Ouvre une page de paiement Stripe pour la formule choisie et renvoie son adresse. */
export async function checkoutUrl(u: User, o: Offer, period: Period) {
  const base = await baseUrl();
  if (whopEnabled()) return whopCheckoutUrl(u, o, period, base);
  const welcome = o.id === "premium" && period === "mensuel" && welcomeEligible(u);
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: await priceId(o, period), quantity: 1 }],
    ...(u.stripeCustomerId ? { customer: u.stripeCustomerId } : { customer_email: u.email }),
    client_reference_id: u.id,
    metadata: { userId: u.id, offer: o.id, period },
    subscription_data: { metadata: { userId: u.id, offer: o.id, period } },
    // Stripe refuse un coupon et la saisie de codes promo en même temps.
    ...(welcome ? { discounts: [{ coupon: await welcomeCoupon() }] } : { allow_promotion_codes: true }),
    locale: "fr",
    // Trace de l'accord donné sur /abonnement/choix (CGV + accès immédiat, art. L221-28 du Code de la consommation).
    custom_text: { submit: { message: `En validant, tu confirmes accepter les CGV (${base}/cgv) et demander l'accès immédiat, ce qui met fin au droit de rétractation de 14 jours. Résiliable à tout moment depuis tes paramètres.` } },
    success_url: `${base}/abonnement/merci?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/abonnement?annule=1`,
  });
  return session.url!;
}

/** Recopie l'état d'un abonnement Stripe sur le compte. */
export async function syncSubscription(sub: Stripe.Subscription, userId?: string) {
  const db = await getDb();
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const item = sub.items.data[0];
  const end = item?.current_period_end;
  // Formule lue sur le prix (mk_<formule>_<période>_<centimes>) : reste juste après un changement de formule dans le portail Stripe.
  const m = /^mk_(premium|vip)_(mensuel|annuel)_/.exec(item?.price?.lookup_key ?? "");
  const values = {
    plan: m?.[1] ?? sub.metadata.offer ?? null,
    planPeriod: m?.[2] ?? sub.metadata.period ?? null,
    subStatus: sub.status,
    stripeCustomerId: customer,
    stripeSubscriptionId: sub.id,
    currentPeriodEnd: end ? new Date(end * 1000) : null,
  };
  const id = userId ?? sub.metadata.userId;
  if (id) await db.update(schema.users).set(values).where(eq(schema.users.id, id));
  else await db.update(schema.users).set(values).where(eq(schema.users.stripeCustomerId, customer));
}

/** Après le paiement : relit la session Checkout et active l'abonnement sans attendre le webhook. */
export async function syncCheckout(sessionId: string, userId: string) {
  const s = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["subscription", "subscription.items.data.price"] });
  if (s.client_reference_id !== userId || !s.subscription || typeof s.subscription === "string") return false;
  await syncSubscription(s.subscription, userId);
  return ACTIVE.has(s.subscription.status);
}

export async function portalUrl(u: User) {
  if (whopEnabled()) { const w = await whopManageUrl(u); if (w) return w; }
  if (!u.stripeCustomerId || !process.env.STRIPE_SECRET_KEY) return null;
  const s = await stripe().billingPortal.sessions.create({ customer: u.stripeCustomerId, return_url: `${await baseUrl()}/parametres`, locale: "fr" });
  return s.url;
}
