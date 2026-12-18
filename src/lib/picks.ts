import "server-only";
import { after } from "next/server";
import { cache } from "react";
import { and, desc, eq, gte, isNull, lt, ne, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { screen, evaluate, STRATEGY, type Pick } from "@/lib/strategy";
import { aiEnabled, writeAnalysis, type AiAnalysis, type Source } from "@/lib/ai";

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
    `${p.name} (${p.sector}) fait croître son chiffre d'affaires de ${pc(m.growth)} par an depuis 3 ans.`,
    m.marginDelta != null ? `La marge opérationnelle ${m.marginDelta > 0 ? "progresse" : "recule"} de ${pts(m.marginDelta)} sur la période${m.margin != null ? ` (${pc(m.margin)} aujourd'hui)` : ""}.` : "",
    m.fcfGrowth != null ? `Le free cash flow évolue de ${pc(m.fcfGrowth)} par an.` : "",
    m.dilution != null ? `Nombre d'actions : ${pc(m.dilution)} par an${m.dilution < 0.02 ? ", dilution faible" : ""}.` : "",
    `À confirmer à chaque publication : la taille de son marché, sa position face aux concurrents et la régularité de la croissance.`,
  ];
  return parts.filter(Boolean).join(" ");
}

/**
 * Stock pick du jour, sans intervention humaine : la meilleure entreprise du filtre (CA > 15 %/an),
 * hors des titres déjà retenus ces 90 derniers jours et des picks encore en cours. Appelé chaque matin par le cron.
 * Idempotent : ne fait rien si un pick automatique a déjà été publié ces 20 dernières heures.
 */
export async function pickDaily({ ai = true }: { ai?: boolean } = {}) {
  const db = await getDb();
  const [last] = await db.select({ id: schema.calls.id, symbol: schema.calls.symbol }).from(schema.calls)
    .where(and(eq(schema.calls.source, "auto"), gte(schema.calls.createdAt, new Date(Date.now() - 20 * 3600_000)))).limit(1);
  if (last) return { ...last, skipped: true };
  const recent = await db.select({ symbol: schema.calls.symbol, status: schema.calls.status, createdAt: schema.calls.createdAt }).from(schema.calls);
  const skip = new Set(recent.filter((r) => r.status === "open" || r.createdAt.getTime() > Date.now() - 90 * DAY).map((r) => r.symbol));
  const ranked = (await screen().catch(() => [])).filter((x) => (x.metrics.growth ?? 0) > 0.15).sort((a, b) => b.score - a.score);
  const p = ranked.find((x) => !skip.has(x.symbol)) ?? ranked.find((x) => !recent.some((r) => r.symbol === x.symbol && r.status === "open"));
  if (!p) return null;
  const title = titleOf(p);
  const [row] = await db.insert(schema.calls).values({
    authorId: null, source: "auto", symbol: p.symbol, name: p.name, title, thesis: thesisOf(p),
    entryPrice: p.price, currency: p.currency, targetPrice: null, horizon: "18 mois", analysis: snapshot(p),
  }).returning({ id: schema.calls.id, symbol: schema.calls.symbol });
  // Rédaction par l'IA (si la clé est configurée) ; sinon la thèse factuelle ci-dessus reste en place.
  if (ai && aiEnabled()) await aiRewrite(row.id, p.symbol);
  return { ...row, skipped: false };
}

async function aiRewrite(id: string, symbol: string) {
  const text = await writeAnalysis(symbol);
  if (text) await (await getDb()).update(schema.calls).set(aiFields(text)).where(eq(schema.calls.id, id));
}

/** Colonnes d'un pick remplies à partir du texte de l'IA. */
export function aiFields(ai: AiAnalysis & { sources?: Source[] }) {
  return {
    title: ai.title.slice(0, 120), thesis: ai.thesis, opinion: ai.opinion, opportunities: ai.opportunities.join("\n"), risks: ai.risks.join("\n"),
    conviction: ai.conviction, verdict: ai.verdict.slice(0, 300), sources: ai.sources ?? [], aiAt: new Date(),
  };
}

/** Titre et thèse factuels (sans IA), tirés des comptes publiés. */
export async function factualText(symbol: string) {
  const [q] = await market.quotes([symbol]).catch(() => []);
  if (!q) return null;
  const [pr, f] = await Promise.all([market.profile(symbol).catch(() => null), market.financials(symbol).catch(() => [])]);
  const e = evaluate(q, pr, f);
  if (!e) return null;
  return { title: titleOf(e), thesis: thesisOf(e) };
}

function titleOf(p: Pick) {
  return `Chiffre d'affaires ${pc(p.metrics.growth)} par an sur 3 ans${p.metrics.marginDelta && p.metrics.marginDelta > 0 ? ", marges en hausse" : ""}`;
}

export type PickRow = typeof schema.calls.$inferSelect & { now: number; perf: number; fresh: boolean };

/** Nombre de stock picks « en cours de semaine » réservés à Premium : les 7 plus récents (un par jour, liste glissante). */
export const WEEK_COUNT = 7;

/** Tous les stock picks avec leur cours actuel et leur performance depuis la publication.
 *  `fresh` = parmi les 7 picks en cours les plus récents : chaque nouveau pick fait sortir le plus ancien. */
/** Mémorisé pour la durée d'une requête : plusieurs blocs d'une même page le demandent. */
export const allPicks = cache(async (): Promise<PickRow[]> => {
  const db = await getDb();
  let rows = (await db.select().from(schema.calls).orderBy(desc(schema.calls.createdAt))).filter((c) => c.symbol.includes("."));
  // Filet de sécurité : attendu seulement s'il n'y a encore aucun pick, sinon fait après l'envoi de la page (aucune attente au clic).
  if (!rows.length) {
    await catchUp();
    rows = (await db.select().from(schema.calls).orderBy(desc(schema.calls.createdAt))).filter((c) => c.symbol.includes("."));
  } else if (Date.now() - lastCheck >= 10 * 60_000) {
    try { after(catchUp); } catch { void catchUp().catch(() => {}); }
  }
  const quotes = await market.quotes([...new Set(rows.filter((c) => c.status === "open").map((c) => c.symbol))]).catch(() => []);
  const qOf = Object.fromEntries(quotes.map((q) => [q.symbol, q]));
  const freshIds = new Set(rows.filter((c) => c.status === "open" && c.source !== "legacy").slice(0, WEEK_COUNT).map((c) => c.id));
  return rows.map((c) => {
    const now = c.status === "closed" ? c.exitPrice ?? c.entryPrice : qOf[c.symbol]?.price ?? c.entryPrice;
    return { ...c, now, perf: now / c.entryPrice - 1, fresh: freshIds.has(c.id) };
  });
});

/** Ids des picks réservés à Premium (les 7 plus récents en cours). */
export async function freshIds() {
  const db = await getDb();
  const r = await db.select({ id: schema.calls.id }).from(schema.calls).where(and(eq(schema.calls.status, "open"), ne(schema.calls.source, "legacy"))).orderBy(desc(schema.calls.createdAt)).limit(WEEK_COUNT);
  return new Set(r.map((x) => x.id));
}

/**
 * Filet de sécurité si le cron n'a pas tourné (préversion, panne) : aucun pick du tout, ou dernier pick automatique
 * de plus de 24 h alors qu'il est déjà 9 h passées à Dubaï. Le pick du cron reste la règle.
 */
let lastCheck = 0;
async function catchUp() {
  if (Date.now() - lastCheck < 10 * 60_000) return;
  lastCheck = Date.now();
  await seedLegacy().catch(() => {});
  try {
    const db = await getDb();
    const [last] = await db.select({ createdAt: schema.calls.createdAt }).from(schema.calls).where(eq(schema.calls.source, "auto")).orderBy(desc(schema.calls.createdAt)).limit(1);
    const [any] = await db.select({ id: schema.calls.id }).from(schema.calls).limit(1);
    const dubaiHour = new Date(Date.now() + 4 * 3600_000).getUTCHours();
    if (!any || (!last && dubaiHour >= 9) || (last && Date.now() - last.createdAt.getTime() > 24 * 3600_000 && dubaiHour >= 9)) {
      // Pas d'attente de l'IA pendant l'affichage : la rédaction se fait après la réponse.
      const row = await pickDaily({ ai: false });
      if (row && !row.skipped && aiEnabled()) after(() => aiRewrite(row.id, row.symbol));
    }
  } catch { /* données indisponibles : on réessaiera */ }
}

/**
 * Anciens stock picks publiés par Scale Investor avant l'application (liste de Hugo, 17/12/2026).
 * Jour exact inconnu : prix d'entrée = clôture du premier jour de cotation du mois indiqué.
 */
const LEGACY: [symbol: string, month: string, label: string][] = [
  ["PLTR.US", "2025-03", "mars 2025"],
  ["PANW.US", "2025-06", "juin 2025"],
  ["CRWD.US", "2025-07", "juillet 2025"],
  ["FTNT.US", "2025-08", "août 2025"],
  ["MU.US", "2025-12", "décembre 2025"],
  ["AMD.US", "2026-01", "janvier 2026"],
  ["ZETA.US", "2026-01", "janvier 2026"],
];

/** Ajoute une fois pour toutes les anciens picks, avec le vrai cours historique du mois (réessaie si les cours manquent). */
async function seedLegacy() {
  const db = await getDb();
  const have = new Set((await db.select({ symbol: schema.calls.symbol }).from(schema.calls).where(eq(schema.calls.source, "legacy"))).map((r) => r.symbol));
  for (const [symbol, month, label] of LEGACY) {
    if (have.has(symbol)) continue;
    const bars = await market.history(symbol, 3).catch(() => []);
    const bar = bars.find((b) => b.time.startsWith(month));
    if (!bar) continue;
    const [pr] = await Promise.all([market.profile(symbol).catch(() => null)]);
    await db.insert(schema.calls).values({
      authorId: null, source: "legacy", symbol, name: pr?.name ?? symbol,
      title: `Notre stock pick de ${label}`,
      thesis: `Action sélectionnée par Scale Investor en ${label}, avant le lancement de MarketKap. Performance calculée depuis le cours de clôture du ${new Date(bar.time + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} (${bar.close.toFixed(2)} ${pr?.currency ?? "USD"}).`,
      entryPrice: bar.close, currency: pr?.currency ?? "USD", horizon: null, createdAt: new Date(bar.time + "T21:00:00Z"),
    });
  }
}

/** Début de la semaine en cours (lundi 00:00, heure de Dubaï, UTC+4). */
export function weekStart(now = new Date()) {
  const d = new Date(now.getTime() + 4 * 3600_000);
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow) - 4 * 3600_000);
}

/**
 * Analyses à refaire avec la nouvelle rédaction (conviction + recherche web) : jamais rédigées par l'IA.
 * Un pick est « réservé » avant la rédaction pour éviter deux rédactions en parallèle ; réservation abandonnée après 15 min.
 */
export async function refreshAnalysis(id: string): Promise<boolean> {
  if (!aiEnabled()) return false;
  const db = await getDb();
  const claim = new Date(Date.now() - 50 * 365 * 864e5); // marqueur « en cours » très ancien, jamais confondu avec une vraie date
  const stale = new Date(claim.getTime() - 15 * 60e3);
  const [c] = await db.update(schema.calls).set({ aiAt: claim })
    .where(and(eq(schema.calls.id, id), or(isNull(schema.calls.aiAt), lt(schema.calls.aiAt, stale))))
    .returning({ symbol: schema.calls.symbol });
  if (!c) return false;
  const text = await writeAnalysis(c.symbol).catch(() => null);
  await db.update(schema.calls).set(text ? aiFields(text) : { aiAt: null }).where(eq(schema.calls.id, id));
  return !!text;
}

/** Les picks dont l'analyse n'a pas encore la nouvelle rédaction, du plus récent au plus ancien. */
export async function staleAnalyses(limit = 2) {
  const db = await getDb();
  return db.select({ id: schema.calls.id }).from(schema.calls).where(isNull(schema.calls.aiAt)).orderBy(desc(schema.calls.createdAt)).limit(limit);
}
