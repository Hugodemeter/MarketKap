import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "./auth";
import { isPremium } from "./billing";
import { isAdvisor } from "./roles";

export const ROOMS = ["commun", "scale"] as const;
export type Room = (typeof ROOMS)[number];
export const isRoom = (r: string): r is Room => (ROOMS as readonly string[]).includes(r);

/** Salon commun : membres Premium. Salon Scale : membres activés à la main dans l'admin. */
export const COMMON_NEEDS_PREMIUM = true;
export function canChat(user: User | null, room: Room) {
  if (!user) return false;
  if (isAdvisor(user)) return true;
  return room === "scale" ? user.scaleMember : COMMON_NEEDS_PREMIUM ? isPremium(user) : true;
}

export type ChatMsg = { id: string; body: string; at: string; author: string; mine: boolean; staff: boolean; userId: string };

/** « Hugo Demeter » → « Hugo D. » : prénom et initiale seulement, entre membres. */
const shortName = (n: string) => { const [a, ...r] = n.trim().split(/\s+/); return r.length ? `${a} ${r.at(-1)![0].toUpperCase()}.` : a; };

export async function chatMessages(room: Room, me: User): Promise<ChatMsg[]> {
  const db = await getDb();
  const cols = { id: schema.chatMessages.id, body: schema.chatMessages.body, at: schema.chatMessages.createdAt, userId: schema.chatMessages.userId, name: schema.users.name, email: schema.users.email };
  const base = db.select(cols).from(schema.chatMessages).innerJoin(schema.users, eq(schema.users.id, schema.chatMessages.userId));
  const rows = (await base.where(eq(schema.chatMessages.room, room)).orderBy(desc(schema.chatMessages.createdAt)).limit(150)).reverse();
  const staff = (process.env.ADVISOR_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return rows.map((r) => ({
    id: r.id, body: r.body, at: r.at.toISOString(), userId: r.userId, mine: r.userId === me.id,
    staff: staff.includes(r.email.toLowerCase()), author: staff.includes(r.email.toLowerCase()) ? "Scale Investor" : shortName(r.name),
  }));
}

export type RoomPreview = { room: Room; last: { author: string; body: string; at: string; mine: boolean } | null };

/** Dernier message de chaque salon accessible, pour la liste des discussions. */
export async function roomPreviews(me: User): Promise<RoomPreview[]> {
  const db = await getDb();
  const staff = (process.env.ADVISOR_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return Promise.all(ROOMS.map(async (room) => {
    if (!canChat(me, room)) return { room, last: null };
    const [r] = await db.select({ body: schema.chatMessages.body, at: schema.chatMessages.createdAt, userId: schema.chatMessages.userId, name: schema.users.name, email: schema.users.email })
      .from(schema.chatMessages).innerJoin(schema.users, eq(schema.users.id, schema.chatMessages.userId))
      .where(eq(schema.chatMessages.room, room)).orderBy(desc(schema.chatMessages.createdAt)).limit(1);
    if (!r) return { room, last: null };
    const isStaff = staff.includes(r.email.toLowerCase());
    return { room, last: { author: isStaff ? "Scale Investor" : shortName(r.name), body: r.body.slice(0, 120), at: r.at.toISOString(), mine: r.userId === me.id } };
  }));
}
