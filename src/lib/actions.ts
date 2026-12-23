"use server";

import bcrypt from "bcryptjs";
import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { baseUrl, findOffer } from "@/lib/billing";
import { after } from "next/server";
import { PICK_YEAR } from "@/lib/offers";
import { pickWeekly } from "@/lib/toppick";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, destroySession, requireUser } from "./auth";
import { market } from "./market";
import { getUser } from "./auth";
import { isAdvisor } from "./roles";
import { liveAnalysis } from "./picks";
import { generateReport, isReportTitle, reportTitle, restoreReport, saveReport } from "./report";
import { normalizePhone } from "./phone";
import { cookies } from "next/headers";
import { WHOP_REF_COOKIE, claimWhopByEmail, claimWhopRef, normalizeCode, saveCommunityDiscordUrl, saveProgrammeCode } from "./whop";

export type FormState = { error?: string; ok?: boolean; needPrice?: boolean } | undefined;

/* ---------- Comptes ---------- */

const signupSchema = z.object({
  name: z.string().trim().min(1, "Indiquez votre nom").max(80),
  email: z.email("Adresse e-mail invalide").trim().toLowerCase(),
  password: z.string().min(8, "Le mot de passe doit faire au moins 8 caractères").max(200),
});

/** Téléphone obligatoire : indicatif du pays choisi + numéro, enregistré au format international. */
function phoneOf(fd: FormData): { phone: string } | { error: string } {
  const raw = String(fd.get("phone") ?? "").trim();
  if (!raw) return { error: "Indiquez votre numéro de téléphone." };
  const phone = normalizePhone(String(fd.get("phoneCountry") ?? "FR"), raw);
  return phone ? { phone } : { error: "Numéro de téléphone invalide : vérifiez le pays et le numéro." };
}

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const p = signupSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const ph = phoneOf(fd);
  if ("error" in ph) return ph;
  const db = await getDb();
  const exists = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, p.data.email));
  if (exists.length) return { error: "Un compte existe déjà avec cette adresse." };
  const [u] = await db
    .insert(schema.users)
    .values({ name: p.data.name, email: p.data.email, phone: ph.phone, passwordHash: await bcrypt.hash(p.data.password, 12) })
    .returning({ id: schema.users.id });
  await db.insert(schema.portfolios).values({ userId: u.id, name: "Mon portefeuille" });
  await createSession(u.id);
  // Premium choisi sur l'accueil : direction le paiement ; sinon le compte gratuit ouvre directement l'app.
  const offre = String(fd.get("offre") ?? "");
  if (findOffer(offre)) redirect(`/abonnement/choix?offre=${offre}${fd.get("periode") === "annuel" ? "&periode=annuel" : ""}`);
  // Compte gratuit : on propose d'abord l'offre de bienvenue (-50 % sur le 1er mois de Premium).
  redirect("/bienvenue");
}

/** Tunnel : création du compte APRÈS le paiement Whop. Le paiement (référence du tunnel) est relié au nouveau compte. */
export async function signupAfterPayment(_: FormState, fd: FormData): Promise<FormState> {
  const p = signupSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const ph = phoneOf(fd);
  if ("error" in ph) return ph;
  const jar = await cookies();
  const ref = jar.get(WHOP_REF_COOKIE)?.value ?? String(fd.get("ref") ?? "");
  const db = await getDb();
  const exists = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, p.data.email));
  if (exists.length) return { error: "Un compte existe déjà avec cette adresse : connecte-toi, ton abonnement y sera rattaché." };
  const [u] = await db
    .insert(schema.users)
    .values({ name: p.data.name, email: p.data.email, phone: ph.phone, passwordHash: await bcrypt.hash(p.data.password, 12) })
    .returning({ id: schema.users.id });
  await db.insert(schema.portfolios).values({ userId: u.id, name: "Mon portefeuille" });
  if (/^[a-f0-9]{32}$/.test(ref)) await claimWhopRef(ref, u.id);
  else await claimWhopByEmail(p.data.email, u.id);
  jar.delete(WHOP_REF_COOKIE);
  await createSession(u.id);
  redirect("/tableau-de-bord?bienvenue=1");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email));
  // Comparaison même si l'utilisateur n'existe pas, pour ne pas révéler les comptes par le temps de réponse.
  const valid = await bcrypt.compare(password, u?.passwordHash ?? "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!u || !valid) return { error: "E-mail ou mot de passe incorrect." };
  // Paiement fait dans le tunnel avant de se connecter : on le rattache à ce compte.
  const jar = await cookies();
  const ref = jar.get(WHOP_REF_COOKIE)?.value;
  if (ref && /^[a-f0-9]{32}$/.test(ref)) { await claimWhopRef(ref, u.id); jar.delete(WHOP_REF_COOKIE); }
  await createSession(u.id);
  redirect("/tableau-de-bord");
}

export async function logout() {
  await destroySession();
  redirect("/");
}

/* ---------- Portefeuilles ---------- */

async function ownPortfolio(id: string) {
  const user = await requireUser();
  const db = await getDb();
  const [p] = await db.select().from(schema.portfolios).where(and(eq(schema.portfolios.id, id), eq(schema.portfolios.userId, user.id)));
  if (!p) throw new Error("Portefeuille introuvable");
  return { db, p, user };
}

const nameSchema = z.string().trim().min(1, "Donnez un nom").max(60);

export async function createPortfolio(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const n = nameSchema.safeParse(fd.get("name"));
  if (!n.success) return { error: n.error.issues[0].message };
  const db = await getDb();
  const [p] = await db.insert(schema.portfolios).values({ userId: user.id, name: n.data }).returning({ id: schema.portfolios.id });
  redirect(`/portefeuilles/${p.id}`);
}

export async function renamePortfolio(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const n = nameSchema.safeParse(fd.get("name"));
  if (!n.success) return { error: n.error.issues[0].message };
  const { db } = await ownPortfolio(id);
  await db.update(schema.portfolios).set({ name: n.data }).where(eq(schema.portfolios.id, id));
  revalidatePath("/portefeuilles", "layout");
  revalidatePath("/tableau-de-bord");
  return { ok: true };
}

export async function deletePortfolio(id: string) {
  const { db } = await ownPortfolio(id);
  await db.delete(schema.portfolios).where(eq(schema.portfolios.id, id));
  redirect("/portefeuilles");
}

/* ---------- Transactions ---------- */

const localToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }); // AAAA-MM-JJ

const txSchema = z.object({
  portfolioId: z.uuid(),
  symbol: z.string().trim().toUpperCase().max(20).default(""),
  type: z.enum(["buy", "sell"]),
  quantity: z.coerce.number().positive("Quantité invalide"),
  price: z.coerce.number().positive("Prix invalide").optional(),
  fees: z.coerce.number().min(0).default(0),
  tradeDate: z.iso.date("Date invalide").default(localToday),
});

export async function addTransaction(_: FormState, fd: FormData): Promise<FormState> {
  const raw = Object.fromEntries([...fd].filter(([, v]) => v !== ""));
  const p = txSchema.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0].message };
  // Action tapée sans être choisie dans la liste : on prend le premier résultat de la recherche.
  if (!p.data.symbol) {
    const q = String(fd.get("query") ?? "").trim();
    const [hit] = q ? await market.search(q).catch(() => []) : [];
    if (!hit) return { error: q ? `Aucune action trouvée pour « ${q} ».` : "Choisissez une action dans la liste." };
    p.data.symbol = hit.symbol;
  }
  const { db } = await ownPortfolio(p.data.portfolioId);
  const profile = await market.profile(p.data.symbol).catch(() => null);
  if (!profile) return { error: `Action « ${p.data.symbol} » introuvable.` };
  // Prix laissé vide : cours du jour.
  const price = p.data.price ?? (await market.quotes([p.data.symbol]).catch(() => []))[0]?.price;
  if (!price) return { error: "Indiquez le prix unitaire." };
  await db.insert(schema.transactions).values({ ...p.data, price, currency: profile.currency });
  revalidatePath(`/portefeuilles/${p.data.portfolioId}`);
  revalidatePath("/tableau-de-bord");
  return { ok: true };
}

export async function deleteTransaction(portfolioId: string, txId: string) {
  const { db } = await ownPortfolio(portfolioId);
  await db.delete(schema.transactions).where(and(eq(schema.transactions.id, txId), eq(schema.transactions.portfolioId, portfolioId)));
  revalidatePath(`/portefeuilles/${portfolioId}`);
  revalidatePath("/tableau-de-bord");
}

/** Retire complètement une action du portefeuille (toutes ses transactions). */
export async function deletePosition(portfolioId: string, symbol: string) {
  const { db } = await ownPortfolio(portfolioId);
  await db.delete(schema.transactions).where(and(eq(schema.transactions.portfolioId, portfolioId), eq(schema.transactions.symbol, symbol)));
  revalidatePath(`/portefeuilles/${portfolioId}`);
  revalidatePath("/tableau-de-bord");
}

/* ---------- Calls (conseiller) ---------- */

async function requireAdvisor() {
  const user = await getUser();
  if (!user || !isAdvisor(user)) throw new Error("Réservé au conseiller");
  return user;
}

const callSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(1, "Choisissez une action").max(20),
  thesis: z.string().trim().max(4000).optional().default(""),
  targetPrice: z.coerce.number({ error: "Indiquez l'objectif de cours" }).positive("Indiquez l'objectif de cours"),
  horizon: z.string().trim().max(40).optional(),
});

/**
 * Publication d'un stock pick : l'objectif de cours est obligatoire (titre « ACTION - Objectif : $XXX »).
 * La note de recherche complète est rédigée juste après, en arrière-plan (src/lib/report.ts) ; la publication n'attend pas.
 */
export async function createCall(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireAdvisor();
  const p = callSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  // Cours : celui du marché, sinon le cours d'entrée saisi ; la publication n'est jamais bloquée faute de données.
  const [mq] = await market.quotes([p.data.symbol]).catch(() => []);
  const typed = Number(String(fd.get("entryPrice") ?? "").replace(",", "."));
  const price = mq && Number.isFinite(mq.price) && mq.price > 0 ? mq.price : typed > 0 ? typed : NaN;
  if (!(price > 0)) return { error: `Cours de « ${p.data.symbol} » indisponible pour l'instant : saisissez le cours d'entrée, puis publiez.`, needPrice: true };
  const profile = mq ? null : await market.profile(p.data.symbol).catch(() => null);
  const q = { name: mq?.name ?? profile?.name ?? p.data.symbol, price, currency: mq?.currency ?? profile?.currency ?? "EUR" };
  if (p.data.targetPrice <= q.price) return { error: `L'objectif doit être au-dessus du cours actuel (${q.price.toFixed(2)}).` };
  const db = await getDb();
  if (fd.get("pickYear")) await db.update(schema.calls).set({ pickYear: null }).where(eq(schema.calls.pickYear, PICK_YEAR));
  const [row] = await db.insert(schema.calls).values({
    authorId: user.id, symbol: p.data.symbol, name: q.name,
    title: reportTitle(p.data.symbol, p.data.targetPrice, q.currency),
    thesis: p.data.thesis || "Notre analyse complète est en cours de rédaction.",
    entryPrice: q.price, currency: q.currency, targetPrice: p.data.targetPrice,
    horizon: p.data.horizon || null,
    pickYear: fd.get("pickYear") ? PICK_YEAR : null,
    source: "manual", analysis: await liveAnalysis(p.data.symbol).catch(() => null),
  }).returning({ id: schema.calls.id });
  // Rédaction de la note après la réponse : recherche web + rédaction (2 à 4 min), visible dans « Notre analyse ».
  after(async () => {
    await generateReport(row.id, p.data.thesis || undefined).catch(() => "error");
    revalidatePath(`/actions/${encodeURIComponent(p.data.symbol)}`);
    revalidatePath("/stock-picks", "layout");
  });
  revalidatePath("/explorer");
  revalidatePath("/stock-picks", "layout");
  revalidatePath("/tableau-de-bord");
  return { ok: true };
}

/** Fixe (ou retire) l'objectif de cours d'un stock pick, par exemple sur un pick automatique. */
export async function setPickTarget(id: string, fd: FormData) {
  await requireAdvisor();
  const raw = String(fd.get("targetPrice") ?? "").replace(",", ".").trim();
  const v = raw === "" ? null : Number(raw);
  if (v != null && !(v > 0)) return;
  const db = await getDb();
  await db.update(schema.calls).set({ targetPrice: v }).where(eq(schema.calls.id, id));
  revalidatePath(`/stock-picks/${id}`);
  revalidatePath("/stock-picks", "layout");
}

/** Rédaction de l'onglet « Notre analyse » par le conseiller : thèse, avis, risques, opportunités, objectif de cours. */
export async function savePickAnalysis(id: string, fd: FormData) {
  await requireAdvisor();
  const t = (k: string) => { const v = String(fd.get(k) ?? "").trim(); return v ? v.slice(0, 6000) : null; };
  const raw = String(fd.get("targetPrice") ?? "").replace(",", ".").trim();
  const target = raw === "" ? null : Number(raw);
  const db = await getDb();
  const [c] = await db.select().from(schema.calls).where(eq(schema.calls.id, id));
  if (!c) return;
  const num = (k: string) => { const r = String(fd.get(k) ?? "").replace(",", ".").trim(); const v = Number(r); return r && v > 0 ? v : null; };
  const day = (k: string) => { const r = String(fd.get(k) ?? "").trim(); const d = r ? new Date(`${r}T12:00:00Z`) : null; return d && !isNaN(+d) ? d : null; };
  // Titre au format « ACTION - Objectif : $XXX » : recalculé quand l'objectif change.
  const title = t("title")?.slice(0, 200) ?? c.title;
  const newTarget = target != null && target > 0 ? target : null;
  await db.update(schema.calls).set({
    title: isReportTitle(title) ? reportTitle(c.symbol, newTarget, c.currency) : title,
    thesis: t("thesis") ?? c.thesis, opinion: fd.has("opinion") ? t("opinion") : c.opinion, risks: fd.has("risks") ? t("risks") : c.risks, opportunities: fd.has("opportunities") ? t("opportunities") : c.opportunities,
    targetPrice: target != null && target > 0 ? target : null,
    entryPrice: num("entryPrice") ?? c.entryPrice,
    createdAt: day("createdAt") ?? c.createdAt,
    horizon: fd.has("horizon") ? t("horizon")?.slice(0, 40) ?? null : c.horizon,
    ...(c.status === "closed" ? { exitPrice: num("exitPrice") ?? c.exitPrice, closedAt: day("closedAt") ?? c.closedAt } : {}),
  }).where(eq(schema.calls.id, id));
  revalidatePath("/tableau-de-bord");
  revalidatePath("/explorer");
  revalidatePath(`/actions/${encodeURIComponent(c.symbol)}`);
  revalidatePath("/stock-picks", "layout");
}

const pickPaths = (symbol: string) => {
  revalidatePath(`/actions/${encodeURIComponent(symbol)}`);
  revalidatePath("/stock-picks", "layout");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/explorer");
};
const symbolOf = async (id: string) => (await (await getDb()).select({ symbol: schema.calls.symbol }).from(schema.calls).where(eq(schema.calls.id, id)))[0]?.symbol;

/** Régénère la note de recherche (nouveaux résultats publiés…) : en arrière-plan, l'ancienne version reste récupérable. */
export async function regenReport(id: string) {
  await requireAdvisor();
  const symbol = await symbolOf(id);
  if (!symbol) return;
  after(async () => { await generateReport(id).catch(() => "error"); pickPaths(symbol); });
  // Le statut « en cours » est posé tout de suite par generateReport ; on laisse un instant pour l'afficher.
  await new Promise((r) => setTimeout(r, 400));
  pickPaths(symbol);
}

/** Enregistre la note modifiée à la main. */
export async function saveReportAction(id: string, fd: FormData) {
  await requireAdvisor();
  const symbol = await symbolOf(id);
  if (!symbol) return;
  await saveReport(id, String(fd.get("body") ?? ""));
  pickPaths(symbol);
}

/** Revient à la version précédente de la note. */
export async function restoreReportAction(id: string) {
  await requireAdvisor();
  const symbol = await symbolOf(id);
  if (!symbol) return;
  await restoreReport(id);
  pickPaths(symbol);
}

/** Désigne (ou retire) un call comme « Notre #1 stock pick » de l'année ; un seul à la fois. */
export async function setYearPick(id: string, on: boolean) {
  await requireAdvisor();
  const db = await getDb();
  if (on) await db.update(schema.calls).set({ pickYear: null }).where(eq(schema.calls.pickYear, PICK_YEAR));
  await db.update(schema.calls).set({ pickYear: on ? PICK_YEAR : null }).where(eq(schema.calls.id, id));
  revalidatePath("/stock-picks", "layout");
  revalidatePath("/explorer");
}

export async function closeCall(id: string) {
  await requireAdvisor();
  const db = await getDb();
  const [c] = await db.select().from(schema.calls).where(eq(schema.calls.id, id));
  if (!c || c.status === "closed") return;
  const [q] = await market.quotes([c.symbol]).catch(() => []);
  await db.update(schema.calls).set({ status: "closed", exitPrice: q?.price ?? c.entryPrice, closedAt: new Date() }).where(eq(schema.calls.id, id));
  revalidatePath("/stock-picks", "layout");
}

export async function deleteCall(id: string) {
  await requireAdvisor();
  const db = await getDb();
  await db.delete(schema.calls).where(eq(schema.calls.id, id));
  revalidatePath("/stock-picks", "layout");
}

/** Modifie la quantité détenue : corrige l'achat s'il est unique, sinon enregistre un achat ou une vente d'ajustement au cours du jour. */
export async function setQuantity(portfolioId: string, symbol: string, _: FormState, fd: FormData): Promise<FormState> {
  const target = Number(String(fd.get("quantity") ?? "").replace(",", "."));
  if (!isFinite(target) || target < 0) return { error: "Quantité invalide" };
  const { db } = await ownPortfolio(portfolioId);
  const txs = await db.select().from(schema.transactions).where(and(eq(schema.transactions.portfolioId, portfolioId), eq(schema.transactions.symbol, symbol)));
  const held = txs.reduce((s, t) => s + (t.type === "buy" ? t.quantity : -t.quantity), 0);
  const diff = target - held;
  if (Math.abs(diff) < 1e-9) return { ok: true };
  if (target === 0) {
    await db.delete(schema.transactions).where(and(eq(schema.transactions.portfolioId, portfolioId), eq(schema.transactions.symbol, symbol)));
  } else if (txs.length === 1 && txs[0].type === "buy") {
    await db.update(schema.transactions).set({ quantity: target }).where(eq(schema.transactions.id, txs[0].id));
  } else {
    const [q] = await market.quotes([symbol]).catch(() => []);
    const buys = txs.filter((t) => t.type === "buy");
    const avg = buys.reduce((s, t) => s + t.price * t.quantity, 0) / (buys.reduce((s, t) => s + t.quantity, 0) || 1);
    const price = q && isFinite(q.price) ? q.price : avg;
    await db.insert(schema.transactions).values({ portfolioId, symbol, type: diff > 0 ? "buy" : "sell", quantity: Math.abs(diff), price, fees: 0, tradeDate: localToday(), currency: txs[0].currency });
  }
  revalidatePath(`/portefeuilles/${portfolioId}`);
  revalidatePath("/tableau-de-bord");
  return { ok: true };
}

/** Modifie une position (quantité et prix de revient) : ses transactions sont remplacées par un achat unique. */
export async function editPosition(portfolioId: string, symbol: string, _: FormState, fd: FormData): Promise<FormState> {
  const num = (k: string) => Number(String(fd.get(k) ?? "").replace(",", "."));
  const quantity = num("quantity"), price = num("price");
  if (!isFinite(quantity) || quantity <= 0) return { error: "Quantité invalide" };
  if (!isFinite(price) || price <= 0) return { error: "Prix d'achat invalide" };
  const { db } = await ownPortfolio(portfolioId);
  const where = and(eq(schema.transactions.portfolioId, portfolioId), eq(schema.transactions.symbol, symbol));
  const txs = await db.select().from(schema.transactions).where(where);
  if (!txs.length) return { error: "Position introuvable" };
  const first = txs.reduce((a, t) => (t.tradeDate < a.tradeDate ? t : a));
  await db.delete(schema.transactions).where(where);
  await db.insert(schema.transactions).values({ portfolioId, symbol, type: "buy", quantity, price, fees: 0, tradeDate: first.tradeDate, currency: first.currency });
  revalidatePath(`/portefeuilles/${portfolioId}`);
  revalidatePath("/tableau-de-bord");
  return { ok: true };
}

/* ---------- Paramètres du compte ---------- */

const profileSchema = z.object({
  name: z.string().trim().min(1, "Indiquez votre nom").max(80),
  email: z.email("Adresse e-mail invalide").trim().toLowerCase(),
});

export async function updateProfile(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const p = profileSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const ph = phoneOf(fd);
  if ("error" in ph) return ph;
  const db = await getDb();
  if (p.data.email !== user.email) {
    const taken = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, p.data.email));
    if (taken.length) return { error: "Cette adresse est déjà utilisée par un autre compte." };
  }
  await db.update(schema.users).set({ name: p.data.name, email: p.data.email, phone: ph.phone }).where(eq(schema.users.id, user.id));
  revalidatePath("/", "layout");
  return { ok: true };
}

const passwordSchema = z.object({
  current: z.string().min(1, "Indiquez votre mot de passe actuel"),
  next: z.string().min(8, "Le nouveau mot de passe doit faire au moins 8 caractères").max(200),
  confirm: z.string(),
}).refine((d) => d.next === d.confirm, { message: "Les deux mots de passe ne correspondent pas" });

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const p = passwordSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const db = await getDb();
  const [u] = await db.select({ h: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, user.id));
  if (!u || !(await bcrypt.compare(p.data.current, u.h))) return { error: "Mot de passe actuel incorrect." };
  await db.update(schema.users).set({ passwordHash: await bcrypt.hash(p.data.next, 12) }).where(eq(schema.users.id, user.id));
  // Les autres sessions ouvertes sont fermées ; celle-ci reste active.
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  await createSession(user.id);
  return { ok: true };
}

/* ---------- Admin ---------- */

/** Offre ou retire Premium à un compte, sans paiement. */
export async function setPremiumGrant(userId: string, on: boolean) {
  await requireAdvisor();
  const db = await getDb();
  await db.update(schema.users).set({ premiumGranted: on }).where(eq(schema.users.id, userId));
  revalidatePath("/admin");
}

/** Code des clients du programme (mois offerts). Changer le code désactive l'ancien ; vide = plus aucun code. */
export async function setProgrammeCode(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdvisor();
  const code = normalizeCode(fd.get("code"));
  if (code && !/^[A-Z0-9-]{6,30}$/.test(code)) return { error: "6 à 30 lettres, chiffres ou tirets, sans espace ni accent." };
  await saveProgrammeCode(code);
  revalidatePath("/admin");
  return { ok: true };
}

/** Lien du bouton « Rejoindre sur Discord » de la page Communauté ; vide = bouton remplacé par « bientôt ». */
export async function setDiscordUrl(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdvisor();
  const url = String(fd.get("url") ?? "").trim();
  if (url && !/^https:\/\/[^\s]+$/.test(url)) return { error: "Colle un lien complet qui commence par https://" };
  await saveCommunityDiscordUrl(url);
  revalidatePath("/admin");
  revalidatePath("/communaute");
  return { ok: true };
}

/** Donne ou retire l'accès au salon « Scale » de la Communauté. */
export async function setScaleMember(userId: string, on: boolean) {
  await requireAdvisor();
  const db = await getDb();
  await db.update(schema.users).set({ scaleMember: on }).where(eq(schema.users.id, userId));
  revalidatePath("/admin");
}

/* ---------- Communauté (chat) ---------- */

/** Publie un message dans un salon, si le membre y a accès. */
export async function sendChatMessage(room: string, body: string): Promise<{ error?: string; ok?: boolean }> {
  const user = await getUser();
  const { canChat, isRoom } = await import("./chat");
  if (!user || !isRoom(room) || !canChat(user, room)) return { error: "Accès refusé." };
  const text = body.replace(/\r\n/g, "\n").trim();
  if (!text) return { error: "Message vide." };
  if (text.length > 2000) return { error: "Message trop long (2 000 caractères maximum)." };
  const db = await getDb();
  await db.insert(schema.chatMessages).values({ room, userId: user.id, body: text });
  return { ok: true };
}

/** Supprime un message : son auteur ou un administrateur (modération). */
export async function deleteChatMessage(id: string): Promise<{ ok?: boolean }> {
  const user = await getUser();
  if (!user) return {};
  const db = await getDb();
  const where = isAdvisor(user) ? eq(schema.chatMessages.id, id) : and(eq(schema.chatMessages.id, id), eq(schema.chatMessages.userId, user.id));
  await db.delete(schema.chatMessages).where(where);
  return { ok: true };
}

/** Relance le choix automatique du Top Pick (en plus du lundi). */
export async function repickWeekly() {
  await requireAdvisor();
  await pickWeekly();
  revalidatePath("/admin");
  revalidatePath("/tableau-de-bord");
  revalidatePath("/explorer");
}

/* ---------- Notre portefeuille (mouvements en direct) ---------- */

const liveSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(1, "Choisissez une action").max(24),
  side: z.enum(["buy", "sell"]),
  quantity: z.coerce.number().positive("Quantité invalide"),
  price: z.union([z.literal(""), z.coerce.number().positive("Prix invalide")]).optional(),
  note: z.string().trim().max(600).optional().default(""),
});

/** Publie un achat ou une vente de notre portefeuille : visible et signalé tout de suite aux clients Premium. */
export async function addLiveTrade(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireAdvisor();
  const p = liveSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  // Achats comme ventes sont acceptés pour n'importe quelle valeur, même hors du portefeuille suivi.
  const [q] = await market.quotes([p.data.symbol]).catch(() => []);
  const prof = q ? null : await market.profile(p.data.symbol).catch(() => null);
  const price = typeof p.data.price === "number" ? p.data.price : q && Number.isFinite(q.price) ? q.price : NaN;
  if (!Number.isFinite(price)) return { error: "Cours indisponible : saisissez le prix d'exécution." };
  const db = await getDb();
  const [trade] = await db.insert(schema.liveTrades).values({
    authorId: user.id, symbol: p.data.symbol, name: q?.name ?? prof?.name ?? p.data.symbol, side: p.data.side,
    quantity: p.data.quantity, price, currency: q?.currency ?? prof?.currency ?? "EUR", note: p.data.note || null,
  }).returning();
  // Alertes app fermée (push + e-mail), envoyées après la réponse pour ne pas faire attendre le conseiller.
  const base = await baseUrl();
  after(async () => { const { notifyLiveTrade } = await import("./notify"); await notifyLiveTrade(trade, base).catch(() => {}); });
  revalidatePath("/stock-picks");
  revalidatePath("/admin/notre-portefeuille");
  revalidatePath("/tableau-de-bord");
  return { ok: true };
}

/** Supprime un mouvement publié par erreur. */
export async function deleteLiveTrade(id: string) {
  await requireAdvisor();
  const db = await getDb();
  await db.delete(schema.liveTrades).where(eq(schema.liveTrades.id, id));
  revalidatePath("/admin/notre-portefeuille");
  revalidatePath("/stock-picks");
  revalidatePath("/tableau-de-bord");
}

/**
 * Admin, gestion comme un portefeuille client : corrige une ligne de notre portefeuille (quantité, PRU).
 * Les mouvements de ce titre sont remplacés par un achat unique daté du premier achat, sans alerte aux clients.
 */
export async function editLivePosition(symbol: string, _: FormState, fd: FormData): Promise<FormState> {
  const user = await requireAdvisor();
  const quantity = Number(fd.get("quantity")), price = Number(fd.get("price"));
  if (!(quantity >= 0) || !(price > 0)) return { error: "Quantité ou prix invalide." };
  const db = await getDb();
  const rows = await db.select().from(schema.liveTrades).where(eq(schema.liveTrades.symbol, symbol)).orderBy(asc(schema.liveTrades.createdAt));
  if (!rows.length) return { error: "Ligne introuvable." };
  const first = rows[0];
  await db.delete(schema.liveTrades).where(eq(schema.liveTrades.symbol, symbol));
  if (quantity > 0) await db.insert(schema.liveTrades).values({
    authorId: user.id, symbol, name: first.name, side: "buy", quantity, price, currency: first.currency, note: first.note, createdAt: first.createdAt,
  });
  revalidatePath("/stock-picks"); revalidatePath("/admin/notre-portefeuille"); revalidatePath("/tableau-de-bord");
  return { ok: true };
}

/** Admin : retire une ligne de notre portefeuille et tous ses mouvements (correction, sans alerte aux clients). */
export async function deleteLivePosition(symbol: string) {
  await requireAdvisor();
  const db = await getDb();
  await db.delete(schema.liveTrades).where(eq(schema.liveTrades.symbol, symbol));
  revalidatePath("/stock-picks"); revalidatePath("/admin/notre-portefeuille"); revalidatePath("/tableau-de-bord");
}

/** Le client choisit de recevoir (ou non) un e-mail à chaque mouvement de notre portefeuille. */
export async function setLiveEmail(on: boolean) {
  const user = await requireUser();
  const db = await getDb();
  await db.update(schema.users).set({ liveEmail: on }).where(eq(schema.users.id, user.id));
  revalidatePath("/parametres");
}

/** Lit un prix saisi librement : « 1 250,50 € », « $250 », « 250.5 »… (vide = null, illisible = NaN). */
const posNum = (v: FormDataEntryValue | null) => {
  const raw = String(v ?? "").replace(/[\s\u00a0\u202f$€£¥]|US|EUR|USD/gi, "").replace(",", ".").trim();
  return raw === "" ? null : Number(raw);
};

/** Admin, page Stock Picks : corrige le prix d'achat (cours de publication) et l'objectif d'un stock pick. */
export async function editPickNumbers(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdvisor();
  const entry = posNum(fd.get("entryPrice")), target = posNum(fd.get("targetPrice"));
  if (entry != null && !(entry > 0)) return { error: "Prix d'achat invalide." };
  if (target != null && !(target > 0)) return { error: "Objectif invalide." };
  const db = await getDb();
  await db.update(schema.calls).set({ ...(entry != null ? { entryPrice: entry } : {}), targetPrice: target }).where(eq(schema.calls.id, id));
  revalidatePath("/stock-picks", "layout"); revalidatePath("/tableau-de-bord"); revalidatePath("/explorer");
  return { ok: true };
}

/**
 * Admin, page Stock Picks : corrige le PRU et l'objectif d'une ligne de notre portefeuille.
 * Le PRU est corrigé en ajustant d'un même facteur les prix d'achat de ce titre : le journal des mouvements est gardé, sans alerte.
 * L'objectif d'une ligne est rangé dans app_settings (pftarget:SYM) ; vide = on retire l'objectif.
 */
export async function editLiveNumbers(symbol: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdvisor();
  const pru = posNum(fd.get("pru")), target = posNum(fd.get("targetPrice"));
  if (pru != null && !(pru > 0)) return { error: "PRU invalide." };
  if (target != null && !(target > 0)) return { error: "Objectif invalide." };
  const db = await getDb();
  if (pru != null) {
    const { livePortfolio } = await import("./live");
    const cur = (await livePortfolio()).positions.find((p) => p.symbol === symbol);
    if (cur && cur.avgCost > 0 && Math.abs(pru / cur.avgCost - 1) > 1e-9) {
      const f = pru / cur.avgCost;
      const buys = await db.select().from(schema.liveTrades).where(and(eq(schema.liveTrades.symbol, symbol), eq(schema.liveTrades.side, "buy")));
      for (const b of buys) await db.update(schema.liveTrades).set({ price: b.price * f }).where(eq(schema.liveTrades.id, b.id));
    }
  }
  const key = `pftarget:${symbol}`;
  if (target == null) await db.delete(schema.appSettings).where(eq(schema.appSettings.key, key));
  else await db.insert(schema.appSettings).values({ key, value: String(target) }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value: String(target) } });
  revalidatePath("/stock-picks"); revalidatePath("/admin/notre-portefeuille"); revalidatePath("/tableau-de-bord");
  return { ok: true };
}
