import "server-only";
import { and, asc, count, desc, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { LiveTrade } from "@/db/schema";
import { market } from "@/lib/market";
import type { User } from "@/lib/auth";
import { usdConverter, usdPrices } from "@/lib/market/rates";

export type LivePosition = {
  symbol: string; name: string; currency: string;
  quantity: number; avgCost: number; now: number; perf: number; weight: number; valueEur: number; since: Date;
  /** PRU et cours en dollars, au taux du jour, pour l'affichage. */
  usd: { avgCost: number; now: number; currency: string };
};
export type LiveMove = LiveTrade & {
  kind: "Nouvelle ligne" | "Renforcement" | "Allègement" | "Vente totale" | "Vente"; weightAfter: number | null;
  /** P&L depuis l'achat : achat = cours actuel / prix d'achat (ligne encore détenue) ; vente = prix de vente / PRU au moment de la vente (réalisé). */
  pnl: number | null; realized: boolean;
  /** Prix du mouvement en dollars, au taux du jour. */
  usd: { price: number; currency: string };
};

/** Tous les mouvements, du plus ancien au plus récent. */
export async function liveTrades() {
  const db = await getDb();
  return db.select().from(schema.liveTrades).orderBy(asc(schema.liveTrades.createdAt)).catch(() => [] as LiveTrade[]);
}

/** Quantité détenue d'un titre, d'après les mouvements publiés. */
export async function heldQuantity(symbol: string) {
  let q = 0;
  for (const t of await liveTrades()) if (t.symbol === symbol) q += t.side === "buy" ? t.quantity : -t.quantity;
  return Math.max(0, q);
}

/**
 * Positions actuelles (PRU moyen pondéré, perf latente), poids en euros, et journal des mouvements avec leur nature
 * (nouvelle ligne, renforcement, allègement, vente totale). Le poids après mouvement est calculé aux prix du mouvement.
 */
export async function livePortfolio() {
  const trades = await liveTrades();
  const book = new Map<string, { name: string; currency: string; q: number; cost: number; since: Date; last: number }>();
  const kinds = new Map<string, LiveMove["kind"]>();
  const after = new Map<string, number>();
  const sellPnl = new Map<string, number>();
  for (const t of trades) {
    const p = book.get(t.symbol) ?? { name: t.name, currency: t.currency, q: 0, cost: 0, since: t.createdAt, last: t.price };
    if (t.side === "buy") {
      kinds.set(t.id, p.q > 1e-9 ? "Renforcement" : "Nouvelle ligne");
      if (p.q <= 1e-9) p.since = t.createdAt;
      p.cost += t.quantity * t.price; p.q += t.quantity;
    } else {
      const had = p.q > 1e-9;
      const q = Math.min(t.quantity, p.q);
      const avg = p.q ? p.cost / p.q : 0;
      if (had && avg > 0) sellPnl.set(t.id, t.price / avg - 1);
      p.q -= q; p.cost -= avg * q;
      // Vente d'un titre absent du portefeuille suivi : simple mouvement publié, sans effet sur les positions.
      kinds.set(t.id, !had ? "Vente" : p.q <= 1e-9 ? "Vente totale" : "Allègement");
    }
    p.last = t.price;
    book.set(t.symbol, p);
    // poids de la ligne juste après le mouvement, aux derniers prix connus des mouvements (approximation sans change)
    const tot = [...book.values()].reduce((s, b) => s + b.q * b.last, 0);
    after.set(t.id, tot > 0 ? (p.q * p.last) / tot : 0);
  }
  const open = [...book.entries()].filter(([, b]) => b.q > 1e-9);
  const quotes = open.length ? await market.quotes(open.map(([s]) => s)).catch(() => []) : [];
  const qOf = new Map(quotes.map((q) => [q.symbol, q]));
  const curs = [...new Set(open.map(([, b]) => b.currency))];
  const fx = new Map(await Promise.all(curs.map(async (c) => [c, c === "EUR" ? 1 : await market.fx(c, "EUR").catch(() => NaN)] as const)));
  const u = await usdConverter(trades.map((t) => t.currency));
  const positions: LivePosition[] = open.map(([symbol, b]) => {
    const px = qOf.get(symbol)?.price;
    const now = Number.isFinite(px) ? (px as number) : b.last;
    const avgCost = b.cost / b.q;
    const r = fx.get(b.currency);
    return { symbol, name: b.name, currency: b.currency, quantity: b.q, avgCost, now, perf: avgCost ? now / avgCost - 1 : 0, weight: 0, valueEur: b.q * now * (Number.isFinite(r) ? (r as number) : 1), since: b.since, usd: { avgCost: u.value(avgCost, b.currency), now: u.value(now, b.currency), currency: u.currency(b.currency) } };
  });
  const total = positions.reduce((s, p) => s + p.valueEur, 0);
  positions.forEach((p) => (p.weight = total ? p.valueEur / total : 0));
  positions.sort((a, b) => b.weight - a.weight);
  const costEur = positions.reduce((s, p) => s + (p.valueEur / p.now) * p.avgCost, 0);
  const nowOf = new Map(positions.map((p) => [p.symbol, p.now]));
  const moves: LiveMove[] = trades.map((t) => {
    const sold = t.side === "sell";
    const now = nowOf.get(t.symbol);
    const pnl = sold ? sellPnl.get(t.id) ?? null : now != null && t.price > 0 ? now / t.price - 1 : null;
    return { ...t, kind: kinds.get(t.id)!, weightAfter: after.get(t.id) ?? null, pnl, realized: sold, usd: { price: u.value(t.price, t.currency), currency: u.currency(t.currency) } };
  }).reverse();
  return { positions, moves, perf: costEur ? total / costEur - 1 : null };
}

/** Mouvements publiés depuis la dernière visite de « Notre portefeuille » (0 pour un compte gratuit). */
export async function unseenLive(u: (User & { liveSeenAt?: Date | null }) | null, premium: boolean) {
  if (!u || !premium) return 0;
  const db = await getDb();
  const [row] = await db.select({ seen: schema.users.liveSeenAt, created: schema.users.createdAt }).from(schema.users).where(eqId(u.id)).catch(() => []);
  if (!row) return 0;
  const since = row.seen ?? row.created;
  const [c] = await db.select({ n: count() }).from(schema.liveTrades).where(gt(schema.liveTrades.createdAt, since)).catch(() => [{ n: 0 }]);
  return Number(c?.n ?? 0);
}

export async function markLiveSeen(userId: string) {
  const db = await getDb();
  await db.update(schema.users).set({ liveSeenAt: new Date() }).where(eqId(userId)).catch(() => {});
}

/** Derniers mouvements après une date (pour les alertes en direct dans l'app), prix en dollars. */
export async function liveSince(since: Date) {
  const db = await getDb();
  const rows = await db.select({ id: schema.liveTrades.id, symbol: schema.liveTrades.symbol, name: schema.liveTrades.name, side: schema.liveTrades.side, price: schema.liveTrades.price, currency: schema.liveTrades.currency, createdAt: schema.liveTrades.createdAt })
    .from(schema.liveTrades).where(and(gt(schema.liveTrades.createdAt, since))).orderBy(desc(schema.liveTrades.createdAt)).limit(5).catch(() => []);
  return usdPrices(rows);
}

const eqId = (id: string) => eq(schema.users.id, id);
