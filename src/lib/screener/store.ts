import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, lte, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { savedScreens, screenHistory, screenerRows, SCREENER_DDL } from "@/db/screener";
import { market } from "@/lib/market";
import { reportCurrency, stockEntries } from "@/lib/market/catalog";
import { cagr, currentRatios } from "@/lib/analysis";
import { line } from "@/lib/market/statements";
import type { Quote, Statements } from "@/lib/market/types";
import { CAT_FIELDS, FIELD, FREE, NUM_FIELDS, PAGE_SIZE, countConds, type Cond, type Filter, type Query, type Result, type ResultRow } from "./fields";

type Row = typeof screenerRows.$inferSelect;
type Col = keyof Row;
const C = screenerRows as unknown as Record<string, import("drizzle-orm/pg-core").PgColumn>;

/* ---------- Création des tables et de l'univers ---------- */

const g = globalThis as unknown as { __screenerReady?: Promise<void> };

/** Crée les tables au premier appel et insère les actions du référentiel qui n'y sont pas encore. */
export function ensureScreener(): Promise<void> {
  return (g.__screenerReady ??= (async () => {
    const db = await getDb();
    for (const ddl of SCREENER_DDL) await db.execute(sql.raw(ddl));
    // Version 2 : conversion des comptes publiés dans une autre devise ; les lignes Yahoo calculées avant sont refaites.
    const v = await db.execute(sql`insert into app_settings (key, value) values ('screener_version', '2') on conflict (key) do update set value = '2' where app_settings.value <> '2' returning key`);
    if (v.rows.length) await db.execute(sql`update screener_rows set fin_at = null where source = 'Yahoo'`);
    const entries = stockEntries();
    const [{ n }] = (await db.execute(sql`select count(*)::int as n from screener_rows`)).rows as { n: number }[];
    if (n >= entries.length) return;
    for (let i = 0; i < entries.length; i += 500) {
      await db.insert(screenerRows).values(entries.slice(i, i + 500).map((e) => ({
        symbol: e.symbol, name: e.name, sector: e.sector || null, industry: e.industry || null, country: e.country || null,
        exchange: e.exchange || null, currency: e.currency || "USD", size: e.size || 0,
      }))).onConflictDoNothing();
    }
  })().catch((e) => { g.__screenerReady = undefined; throw e; }));
}

/* ---------- Calcul d'une ligne ---------- */

/** Comptes recalculés tous les 7 jours, cours toutes les 18 heures. */
const FUND_DAYS = 7;
const PRICE_HOURS = 18;

type Base = { eps: number | null; epsG5: number | null; rev: number | null; fcf: number | null; ebitda: number | null; netDebt: number | null; shares: number | null };
const ok = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const pos = (a: number | null, b: number | null) => (ok(a) && ok(b) && b > 0 ? a / b : null);
const fin = (v: number | null | undefined) => (ok(v) ? v : null);

/** Valorisation à partir des grandeurs de base et du cours : mêmes formules que l'onglet Ratios (`currentRatios`). */
function valuation(b: Base, price: number | null) {
  const mcap = ok(price) && ok(b.shares) ? price * b.shares : null;
  const pe = pos(price, b.eps);
  const ev = mcap != null && b.netDebt != null ? mcap + b.netDebt : mcap;
  return {
    mcap, pe, peg: pe && ok(b.epsG5) && b.epsG5 > 0 ? pe / (b.epsG5 * 100) : null,
    ps: pos(mcap, b.rev), pfcf: pos(mcap, b.fcf), ev_ebitda: pos(ev, b.ebitda),
  };
}

const fxCache = new Map<string, { at: number; v: number | null }>();
async function fxEur(cur: string): Promise<number | null> {
  if (cur === "EUR") return 1;
  const hit = fxCache.get(cur);
  if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.v;
  const v = await market.fx(cur, "EUR").then((x) => (Number.isFinite(x) && x > 0 ? x : null)).catch(() => null);
  fxCache.set(cur, { at: Date.now(), v });
  return v;
}

/** Multiplie les montants (pas les nombres d'actions) d'états financiers par un taux de change. */
function convert(st: Statements | null, rate: number): Statements | null {
  if (!st || rate === 1) return st;
  const m = (ls: Statements["income"]) => ls.map((l) => (l.kind === "shares" ? l : { ...l, values: l.values.map((v) => (v == null ? v : v * rate)) }));
  return { ...st, income: m(st.income), balance: m(st.balance), cashflow: m(st.cashflow) };
}

/** Comptes complets + cours : recalcule tous les critères d'une action. */
async function computeFull(symbol: string, currency: string): Promise<Partial<Row>> {
  const S = (p: "annual" | "quarter" | "ttm") => (market.statements ? market.statements(symbol, p).catch(() => null) : Promise.resolve(null));
  const [annual0, q0, ttm0, quotes, repCur] = await Promise.all([
    S("annual"), S("quarter"), S("ttm"), market.quotes([symbol]).catch(() => [] as Quote[]),
    market.id === "catalog" ? reportCurrency(symbol).catch(() => null) : Promise.resolve(null),
  ]);
  const quote = quotes[0];
  // Comptes publiés dans une autre devise que la cotation : convertis dans la devise de cotation,
  // sinon le PER, le P/FCF, la VE/EBITDA… mélangeraient deux devises.
  let rate = 1;
  if (repCur && repCur !== currency) {
    const x = await market.fx(repCur, currency).catch(() => NaN);
    if (!(Number.isFinite(x) && x > 0)) throw new Error(`taux ${repCur}/${currency} indisponible`);
    rate = x;
  }
  const annual = convert(annual0, rate), q = convert(q0, rate), ttm = convert(ttm0, rate);
  const price = quote && Number.isFinite(quote.price) ? quote.price : null;
  const fx = await fxEur(currency);
  const now = new Date();
  const priceCols = { price, change_pct: quote && Number.isFinite(quote.changePct) ? quote.changePct : null, fx_eur: fx, price_at: price != null ? now : null };
  if (!ttm) {
    // Ni comptes ni cours : source injoignable, on garde les anciennes valeurs et on réessaie plus tard.
    if (price == null) throw new Error("source indisponible");
    // Cours sans comptes (pas de comptes publiés en source gratuite, ou panne passagère) : nouvel essai dans un jour,
    // sans effacer des comptes déjà calculés.
    return { ...priceCols, mcap: fin(quote?.marketCap), mcap_eur: fx && ok(quote?.marketCap) ? quote!.marketCap * fx : null, fin_at: new Date(Date.now() - (FUND_DAYS - 1) * 864e5), error: "comptes indisponibles" };
  }
  const groups = currentRatios({ ttm, q, annual, quote: quote ?? { symbol, name: symbol, price: NaN, change: NaN, changePct: NaN, marketCap: NaN, yearHigh: NaN, yearLow: NaN, currency } });
  const items = groups.flatMap((x) => x.items);
  const R = (label: string) => fin(items.find((i) => i.label === label)?.value ?? null);

  // Grandeurs non publiées par `currentRatios`, calculées de la même manière (12 mois glissants vs 12 mois précédents).
  const T = (k: string) => line(ttm, k)[0] ?? null;
  const n = q?.labels.length ?? 0;
  const ttmPrev = (k: string) => { if (!q || n < 8) return null; const v = line(q, k).slice(n - 8, n - 4); return v.some((x) => x == null) ? null : v.reduce((a, b) => a! + b!, 0)!; };
  const g1 = (k: string) => { const now = T(k), p = ttmPrev(k); return now != null && p != null && p > 0 ? now / p - 1 : null; };
  const A = (k: string) => (annual ? line(annual, k) : []).filter((v): v is number => v != null);
  const shForEps = T("sharesDiluted") ?? T("sharesBasic") ?? T("sharesOut");
  const ni = T("netIncome");
  const eps = T("epsDiluted") ?? T("epsBasic") ?? (ni != null && shForEps ? ni / shForEps : null);
  const debt = T("totalDebt"), cash = T("cash"), sti = T("shortInvest") ?? 0;
  const netDebt = debt != null || cash != null ? (debt ?? 0) - (cash ?? 0) - sti : null;
  const mcap0 = quote && quote.marketCap > 0 ? quote.marketCap : null;
  const base: Base = {
    eps, epsG5: cagr(A("epsDiluted"), 5) ?? cagr(A("epsBasic"), 5), rev: T("revenue"), fcf: T("fcf"), ebitda: T("ebitda"), netDebt,
    shares: mcap0 && price ? mcap0 / price : null,
  };
  const val = valuation(base, price);
  const fcf = T("fcf"), cashAll = cash != null ? cash + sti : null;
  const ends = (st: Statements | null) => st?.ends?.at(-1) ?? null;
  const finEnd = ends(ttm) ?? ends(q) ?? ends(annual);
  return {
    ...priceCols,
    mcap: val.mcap, mcap_eur: fx && val.mcap != null ? val.mcap * fx : null,
    rev_g1: R("Chiffre d'affaires (12 m, sur un an)"), rev_g3: R("Chiffre d'affaires, 3 ans par an"),
    eps_g1: R("BPA dilué (12 m, sur un an)"), eps_g3: fin(cagr(A("epsDiluted"), 3) ?? cagr(A("epsBasic"), 3)),
    ebitda_g1: fin(g1("ebitda")), fcf_g1: fin(g1("fcf")),
    roic: R("ROIC"), roe: R("ROE"), roa: R("ROA"), gm: R("Marge brute"), om: R("Marge opérationnelle"), nm: R("Marge nette"),
    nd_ebitda: R("Dette nette / EBITDA"), de: R("Dette / capitaux propres"), current_ratio: R("Liquidité générale"),
    fcf_eur: fx && ok(fcf) ? fcf * fx : null, cash_eur: fx && ok(cashAll) ? cashAll * fx : null,
    pe: val.pe, peg: val.peg, ev_ebitda: val.ev_ebitda, ps: val.ps, pfcf: val.pfcf,
    base, fin_end: finEnd && /^\d{4}-\d{2}-\d{2}$/.test(finEnd) ? finEnd : null,
    source: (symbol.endsWith(".US") ? "SEC" : "Yahoo") + (rate !== 1 ? ` (${repCur} → ${currency})` : ""), fin_at: now, error: null,
  };
}

/** Cours seul : met à jour le cours, la capitalisation et la valorisation à partir des grandeurs de base. */
async function computePrice(r: Row): Promise<Partial<Row>> {
  const [quote] = await market.quotes([r.symbol]).catch(() => [] as Quote[]);
  const price = quote && Number.isFinite(quote.price) ? quote.price : null;
  if (price == null) return { price_at: new Date() };
  const fx = await fxEur(r.currency);
  const b = r.base as Base | null;
  const val = b ? valuation(b, price) : { mcap: fin(quote.marketCap), pe: null, peg: null, ps: null, pfcf: null, ev_ebitda: null };
  const mcap = val.mcap ?? fin(quote.marketCap);
  return {
    price, change_pct: fin(quote.changePct), fx_eur: fx, price_at: new Date(),
    mcap, mcap_eur: fx && mcap != null ? mcap * fx : null,
    ...(b ? { pe: val.pe, peg: val.peg, ps: val.ps, pfcf: val.pfcf, ev_ebitda: val.ev_ebitda } : {}),
    ...(r.fcf_eur != null && r.fx_eur && fx ? { fcf_eur: (r.fcf_eur / r.fx_eur) * fx } : {}),
    ...(r.cash_eur != null && r.fx_eur && fx ? { cash_eur: (r.cash_eur / r.fx_eur) * fx } : {}),
  };
}

/* ---------- Remplissage en tâche de fond ---------- */


/** Réserve un lot de lignes à traiter (SKIP LOCKED : plusieurs exécutions simultanées ne traitent jamais la même ligne). */
async function claim(kind: "fund" | "price", limit: number): Promise<Row[]> {
  const db = await getDb();
  const cond = kind === "fund"
    ? sql`(fin_at is null or fin_at < now() - make_interval(days => ${FUND_DAYS}))`
    : sql`fin_at is not null and (price_at is null or price_at < now() - make_interval(hours => ${PRICE_HOURS}))`;
  const res = await db.execute(sql`
    update screener_rows set claimed_at = now()
    where symbol in (
      select symbol from screener_rows
      where ${cond} and (claimed_at is null or claimed_at < now() - interval '5 minutes')
      order by (fin_at is null) desc, size desc, fin_at asc nulls first, symbol
      limit ${limit} for update skip locked
    ) returning *`);
  return res.rows as Row[];
}

async function save(symbol: string, data: Partial<Row>) {
  const db = await getDb();
  await db.update(screenerRows).set({ ...data, claimed_at: null }).where(eq(screenerRows.symbol, symbol));
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

export type RefreshReport = { fundamentals: number; prices: number; errors: number; remaining: number };

/** Traite des lots jusqu'à l'échéance : d'abord les comptes manquants ou anciens (> 7 jours), puis les cours (> 18 h). */
export async function refreshScreener(budgetMs: number): Promise<RefreshReport> {
  await ensureScreener();
  const until = Date.now() + budgetMs;
  const rep: RefreshReport = { fundamentals: 0, prices: 0, errors: 0, remaining: 0 };
  while (Date.now() < until - 15_000) {
    let rows = await claim("fund", 12);
    if (rows.length) {
      await pool(rows, 6, async (r) => {
        try {
          await save(r.symbol, { ...(await computeFull(r.symbol, r.currency)), attempts: 0 });
          rep.fundamentals++;
        } catch (e) {
          rep.errors++;
          // Nouvel essai dans un jour (erreur réseau passagère), pas immédiatement.
          await save(r.symbol, { fin_at: new Date(Date.now() - (FUND_DAYS - 1) * 864e5), attempts: r.attempts + 1, error: String((e as Error)?.message ?? e).slice(0, 200) }).catch(() => {});
        }
      });
      continue;
    }
    rows = await claim("price", 30);
    if (!rows.length) break;
    await pool(rows, 8, async (r) => {
      try { await save(r.symbol, await computePrice(r)); rep.prices++; } catch { rep.errors++; await save(r.symbol, { price_at: new Date() }).catch(() => {}); }
    });
  }
  rep.remaining = (await coverage()).stale;
  return rep;
}

/**
 * Petit lot déclenché par une visite (page du screener ou /api/screener/tick) : une seule exécution à la fois
 * (verrou dans app_settings), pour que le remplissage avance aussi entre deux passages du cron.
 */
export async function tickScreener(budgetMs = 50_000): Promise<RefreshReport | null> {
  await ensureScreener();
  const db = await getDb();
  const got = await db.execute(sql`
    insert into app_settings (key, value) values ('screener_lock', ${new Date().toISOString()})
    on conflict (key) do update set value = excluded.value
    where app_settings.value::timestamptz < now() - make_interval(secs => ${Math.ceil(budgetMs / 1000) + 20})
    returning key`);
  if (!got.rows.length) return null;
  try { return await refreshScreener(budgetMs); }
  finally { await db.execute(sql`update app_settings set value = '1970-01-01T00:00:00Z' where key = 'screener_lock'`).catch(() => {}); }
}

/** Ligne d'une action, sans les champs internes (vérification des calculs). */
export async function publicRow(symbol: string) {
  await ensureScreener();
  const db = await getDb();
  const [r] = await db.select().from(screenerRows).where(eq(screenerRows.symbol, symbol));
  if (!r) return null;
  const { claimed_at: _c, attempts: _a, ...rest } = r;
  return rest;
}

/* ---------- Recherche ---------- */

async function coverage() {
  const db = await getDb();
  const [r] = (await db.execute(sql`
    select count(*)::int as universe,
      count(*) filter (where fin_at is not null)::int as done,
      count(*) filter (where fin_at is null or fin_at < now() - make_interval(days => ${FUND_DAYS}) or price_at is null or price_at < now() - make_interval(hours => ${PRICE_HOURS}))::int as stale,
      max(price_at) as prices_at, max(fin_at) as fin_at
    from screener_rows`)).rows as { universe: number; done: number; stale: number; prices_at: Date | string | null; fin_at: Date | string | null }[];
  const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
  return { universe: r.universe, done: r.done, stale: r.stale, pricesAt: iso(r.prices_at), fundamentalsAt: iso(r.fin_at) };
}

function condSql(c: Cond): SQL | undefined {
  if (c.kind === "cat") {
    const f = CAT_FIELDS.find((x) => x.key === c.field);
    return f ? inArray(C[f.col], c.values) : undefined;
  }
  const f = FIELD[c.field];
  if (!f || f.available === false) return undefined;
  const col = C[f.col];
  // Une valeur manquante ne passe jamais un filtre (elle n'est pas considérée comme 0).
  const parts = [isNotNull(col), c.min != null ? gte(col, c.min) : undefined, c.max != null ? lte(col, c.max) : undefined];
  return and(...parts);
}

function whereOf(f: Filter): SQL | undefined {
  const groups = f.groups.map((g) => and(...g.map(condSql).filter(Boolean))).filter((x): x is SQL => !!x);
  const q = f.q?.trim();
  return and(
    isNotNull(screenerRows.fin_at),
    // Actions sans aucune donnée (ni cours ni comptes) : rien à montrer.
    or(isNotNull(screenerRows.price), isNotNull(screenerRows.base)),
    groups.length ? or(...groups) : undefined,
    q ? or(ilike(screenerRows.name, `%${q.replace(/[%_\\]/g, "\\$&")}%`), ilike(screenerRows.symbol, `${q.replace(/[%_\\]/g, "\\$&")}%`)) : undefined,
  );
}

const toResult = (r: Row): ResultRow => ({
  symbol: r.symbol, name: r.name, logo: market.logo(r.symbol), sector: r.sector, country: r.country, exchange: r.exchange, currency: r.currency,
  price: r.price, changePct: r.change_pct, finEnd: r.fin_end,
  values: Object.fromEntries(NUM_FIELDS.filter((f) => f.available !== false).map((f) => [f.key, (r[f.col as Col] as number | null) ?? null])),
});

/** Résultats filtrés, triés et paginés. Compte gratuit : 2 conditions au plus, 25 premiers résultats. */
export async function runQuery(query: Query, opts: { premium: boolean; userId?: string; all?: boolean }): Promise<Result> {
  await ensureScreener();
  const db = await getDb();
  let limited = false;
  if (!opts.premium && countConds(query) > FREE.maxConds) {
    // Côté serveur aussi : on ne garde que les premières conditions autorisées.
    let left = FREE.maxConds;
    query = { ...query, groups: [query.groups.flat().filter(() => left-- > 0)] };
    limited = true;
  }
  const where = whereOf(query);
  const sortCol = query.sort === "name" ? screenerRows.name : C[FIELD[query.sort ?? "mcap"]?.col ?? "mcap_eur"];
  const order = query.dir === "asc" ? sql`${sortCol} asc nulls last` : sql`${sortCol} desc nulls last`;
  const size = opts.all ? 5000 : opts.premium ? PAGE_SIZE : FREE.maxRows;
  const page = opts.premium && !opts.all ? query.page ?? 1 : 1;
  const [rows, [{ total }], cov] = await Promise.all([
    db.select().from(screenerRows).where(where).orderBy(order, asc(screenerRows.symbol)).limit(size).offset((page - 1) * size),
    db.select({ total: sql<number>`count(*)::int` }).from(screenerRows).where(where),
    coverage(),
  ]);
  if (opts.userId && page === 1 && !opts.all && query.groups.length) await remember(opts.userId, query, total).catch(() => {});
  if (!opts.premium && total > FREE.maxRows) limited = true;
  return { rows: rows.map(toResult), total, page, pageSize: size, coverage: cov, limited };
}

/** Valeurs proposées pour les filtres par liste (pays, secteurs, industries, places). */
export async function facets() {
  await ensureScreener();
  const db = await getDb();
  const out: Record<string, string[]> = {};
  for (const f of CAT_FIELDS) {
    const r = await db.execute(sql`select ${sql.identifier(f.col)} as v, count(*)::int as n from screener_rows where ${sql.identifier(f.col)} is not null group by 1 order by 2 desc`);
    out[f.key] = (r.rows as { v: string }[]).map((x) => x.v).filter(Boolean);
  }
  return out;
}

/* ---------- Screeners sauvegardés et historique ---------- */

const sameFilter = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const filterOnly = (q: Query): Filter => ({ groups: q.groups, ...(q.q ? { q: q.q } : {}) });

async function remember(userId: string, q: Query, total: number) {
  const db = await getDb();
  const f = filterOnly(q);
  const [last] = await db.select().from(screenHistory).where(eq(screenHistory.userId, userId)).orderBy(desc(screenHistory.createdAt)).limit(1);
  if (last && sameFilter(last.filter, f)) {
    await db.update(screenHistory).set({ total, createdAt: new Date() }).where(eq(screenHistory.id, last.id));
    return;
  }
  await db.insert(screenHistory).values({ userId, filter: f, total });
  // On garde les 20 dernières recherches.
  await db.execute(sql`delete from screen_history where user_id = ${userId} and id not in (select id from screen_history where user_id = ${userId} order by created_at desc limit 20)`);
}

export async function history(userId: string) {
  await ensureScreener();
  const db = await getDb();
  return db.select().from(screenHistory).where(eq(screenHistory.userId, userId)).orderBy(desc(screenHistory.createdAt)).limit(20);
}

export async function listSaved(userId: string) {
  await ensureScreener();
  const db = await getDb();
  return db.select().from(savedScreens).where(eq(savedScreens.userId, userId)).orderBy(desc(savedScreens.updatedAt));
}

export async function saveScreen(userId: string, name: string, filter: Filter, id?: string) {
  await ensureScreener();
  const db = await getDb();
  if (id) {
    const [r] = await db.update(savedScreens).set({ name, filter, updatedAt: new Date() }).where(and(eq(savedScreens.id, id), eq(savedScreens.userId, userId))).returning();
    return r ?? null;
  }
  const [r] = await db.insert(savedScreens).values({ userId, name, filter }).returning();
  return r;
}

export async function deleteScreen(userId: string, id: string) {
  await ensureScreener();
  const db = await getDb();
  await db.delete(savedScreens).where(and(eq(savedScreens.id, id), eq(savedScreens.userId, userId)));
}

export { coverage as screenerCoverage, filterOnly };
