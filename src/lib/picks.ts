import "server-only";
import { and, desc, eq, gte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { screen, evaluate, STRATEGY, type Pick } from "@/lib/strategy";

/** Un stock pick a 7 jours de « fraîcheur » réservée aux membres Premium, ensuite il rejoint les anciens stock picks. */
export const FRESH_DAYS = 7;
const DAY = 86_400_000;

export type PickAnalysis = {
  growth: number | null; margin: number | null; marginDelta: number | null; fcfGrowth: number | null;
  dilution: number | null; pfcf: number | null; marketCap: number; sector: string; passed: string[]; total: number;
};

export function snapshot(p: Pick): PickAnalysis {
  const { growth, margin, marginDelta, fcfGrowth, dilution, pfcf } = p.metrics;
  return { growth, margin, marginDelta, fcfGrowth, dilution, pfcf, marketCap: p.marketCap, sector: p.sector, passed: p.passed, total: STRATEGY.criteria.length };
}

/** Analyse calculée à la volée (picks publiés à la main avant l'ajout de l'instantané). */
export async function liveAnalysis(symbol: string): Promise<PickAnalysis | null> {
  const [q] = await market.quotes([symbol]).catch(() => []);
  if (!q) return null;
  const [p, f] = await Promise.all([market.profile(symbol).catch(() => null), market.financials(symbol).catch(() => [])]);
  const e = evaluate(q, p, f);
  return e ? snapshot(e) : null;
}

const pc = (v: number | null) => (v == null ? "n.d." : `${v > 0 ? "+" : ""}${Math.round(v * 100)} %`);
const pts = (v: number | null) => (v == null ? "n.d." : `${v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")} pt`);

/** Thèse factuelle, tirée uniquement des comptes publiés : pas de recommandation d'achat, pas de prix cible inventé. */
function thesisOf(p: Pick) {
  const m = p.metrics;
  const parts = [
    `${p.name} (${p.sector}) passe le filtre de la méthode : chiffre d'affaires en croissance de ${pc(m.growth)} par an sur 3 ans.`,
    m.marginDelta != null ? `La marge opérationnelle ${m.marginDelta > 0 ? "progresse" : "recule"} de ${pts(m.marginDelta)} sur la période${m.margin != null ? ` (${pc(m.margin)} aujourd'hui)` : ""}.` : "",
    m.fcfGrowth != null ? `Le free cash flow évolue de ${pc(m.fcfGrowth)} par an.` : "",
    m.dilution != null ? `Nombre d'actions : ${pc(m.dilution)} par an${m.dilution < 0.02 ? ", dilution faible" : ""}.` : "",
    `Critères validés : ${p.passed.length} sur ${STRATEGY.criteria.length}. Reste à valider par l'analyse : le marché mère, la niche et le statut de pure player.`,
  ];
  return parts.filter(Boolean).join(" ");
}

/**
 * Stock pick du jour, sans intervention humaine : la meilleure entreprise du filtre (CA > 15 %/an),
 * hors des titres déjà retenus ces 90 derniers jours et des picks encore en cours. Appelé chaque matin par le cron.
 * Idempotent : ne fait rien si un pick automatique a déjà été publié ces 20 dernières heures.
 */
export async function pickDaily() {
  const db = await getDb();
  const [last] = await db.select({ id: schema.calls.id, symbol: schema.calls.symbol }).from(schema.calls)
    .where(and(eq(schema.calls.source, "auto"), gte(schema.calls.createdAt, new Date(Date.now() - 20 * 3600_000)))).limit(1);
  if (last) return { ...last, skipped: true };
  const recent = await db.select({ symbol: schema.calls.symbol, status: schema.calls.status, createdAt: schema.calls.createdAt }).from(schema.calls);
  const skip = new Set(recent.filter((r) => r.status === "open" || r.createdAt.getTime() > Date.now() - 90 * DAY).map((r) => r.symbol));
  const ranked = (await screen().catch(() => [])).filter((x) => (x.metrics.growth ?? 0) > 0.15).sort((a, b) => b.score - a.score);
  const p = ranked.find((x) => !skip.has(x.symbol)) ?? ranked.find((x) => !recent.some((r) => r.symbol === x.symbol && r.status === "open"));
  if (!p) return null;
  const title = `Chiffre d'affaires ${pc(p.metrics.growth)} par an sur 3 ans${p.metrics.marginDelta && p.metrics.marginDelta > 0 ? ", marges en hausse" : ""}`;
  const [row] = await db.insert(schema.calls).values({
    authorId: null, source: "auto", symbol: p.symbol, name: p.name, title, thesis: thesisOf(p),
    entryPrice: p.price, currency: p.currency, targetPrice: null, horizon: "18 mois", analysis: snapshot(p),
  }).returning({ id: schema.calls.id, symbol: schema.calls.symbol });
  return { ...row, skipped: false };
}

export type PickRow = typeof schema.calls.$inferSelect & { now: number; perf: number; fresh: boolean };

/** Tous les stock picks avec leur cours actuel et leur performance depuis la publication. */
export async function allPicks(): Promise<PickRow[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.calls).orderBy(desc(schema.calls.createdAt));
  const quotes = await market.quotes([...new Set(rows.filter((c) => c.status === "open").map((c) => c.symbol))]).catch(() => []);
  const qOf = Object.fromEntries(quotes.map((q) => [q.symbol, q]));
  return rows.filter((c) => c.symbol.includes(".")).map((c) => {
    const now = c.status === "closed" ? c.exitPrice ?? c.entryPrice : qOf[c.symbol]?.price ?? c.entryPrice;
    return { ...c, now, perf: now / c.entryPrice - 1, fresh: isFresh(c) };
  });
}

/** Réservé Premium : pick encore en cours et publié il y a moins de 7 jours. */
export function isFresh(c: { status: string; createdAt: Date }) {
  return c.status === "open" && c.createdAt.getTime() > Date.now() - FRESH_DAYS * DAY;
}

/** Début de la semaine en cours (lundi 00:00, heure de Dubaï, UTC+4). */
export function weekStart(now = new Date()) {
  const d = new Date(now.getTime() + 4 * 3600_000);
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow) - 4 * 3600_000);
}
