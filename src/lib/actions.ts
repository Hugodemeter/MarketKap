"use server";

import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createSession, destroySession, requireUser } from "./auth";
import { market } from "./market";

export type FormState = { error?: string; ok?: boolean } | undefined;

/* ---------- Comptes ---------- */

const signupSchema = z.object({
  name: z.string().trim().min(1, "Indiquez votre nom").max(80),
  email: z.email("Adresse e-mail invalide").trim().toLowerCase(),
  password: z.string().min(8, "Le mot de passe doit faire au moins 8 caractères").max(200),
});

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const p = signupSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const db = await getDb();
  const exists = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, p.data.email));
  if (exists.length) return { error: "Un compte existe déjà avec cette adresse." };
  const [u] = await db
    .insert(schema.users)
    .values({ name: p.data.name, email: p.data.email, passwordHash: await bcrypt.hash(p.data.password, 12) })
    .returning({ id: schema.users.id });
  await db.insert(schema.portfolios).values({ userId: u.id, name: "Mon portefeuille" });
  await createSession(u.id);
  redirect("/portefeuilles");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email));
  // Comparaison même si l'utilisateur n'existe pas, pour ne pas révéler les comptes par le temps de réponse.
  const valid = await bcrypt.compare(password, u?.passwordHash ?? "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!u || !valid) return { error: "E-mail ou mot de passe incorrect." };
  await createSession(u.id);
  redirect("/portefeuilles");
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
  return { ok: true };
}

export async function deletePortfolio(id: string) {
  const { db } = await ownPortfolio(id);
  await db.delete(schema.portfolios).where(eq(schema.portfolios.id, id));
  redirect("/portefeuilles");
}

/* ---------- Transactions ---------- */

const txSchema = z.object({
  portfolioId: z.uuid(),
  symbol: z.string().trim().toUpperCase().min(1, "Choisissez une action").max(20),
  type: z.enum(["buy", "sell"]),
  quantity: z.coerce.number().positive("Quantité invalide"),
  price: z.coerce.number().positive("Prix invalide"),
  fees: z.coerce.number().min(0).default(0),
  tradeDate: z.iso.date("Date invalide"),
});

export async function addTransaction(_: FormState, fd: FormData): Promise<FormState> {
  const p = txSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const { db } = await ownPortfolio(p.data.portfolioId);
  const profile = await market.profile(p.data.symbol).catch(() => null);
  if (!profile) return { error: `Action « ${p.data.symbol} » introuvable.` };
  await db.insert(schema.transactions).values({ ...p.data, currency: profile.currency });
  revalidatePath(`/portefeuilles/${p.data.portfolioId}`);
  return { ok: true };
}

export async function deleteTransaction(portfolioId: string, txId: string) {
  const { db } = await ownPortfolio(portfolioId);
  await db.delete(schema.transactions).where(and(eq(schema.transactions.id, txId), eq(schema.transactions.portfolioId, portfolioId)));
  revalidatePath(`/portefeuilles/${portfolioId}`);
}
