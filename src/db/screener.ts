import { doublePrecision, integer, jsonb, pgTable, text, timestamp, uuid, date } from "drizzle-orm/pg-core";

/**
 * Tables du screener. Créées à la demande par `ensureScreener()` (CREATE TABLE IF NOT EXISTS), sans passer par le
 * journal des migrations, pour ne pas entrer en conflit avec les migrations des autres branches.
 * Les noms des propriétés reprennent les noms SQL : ils servent directement de clés dans `NUM_FIELDS.col`.
 */
const n = (name: string) => doublePrecision(name);

export const screenerRows = pgTable("screener_rows", {
  symbol: text("symbol").primaryKey(),
  name: text("name").notNull(),
  sector: text("sector"),
  industry: text("industry"),
  country: text("country"),
  exchange: text("exchange"),
  currency: text("currency").notNull(),
  size: integer("size").notNull().default(0),
  price: n("price"),
  change_pct: n("change_pct"),
  mcap: n("mcap"),
  mcap_eur: n("mcap_eur"),
  fx_eur: n("fx_eur"),
  rev_g1: n("rev_g1"), rev_g3: n("rev_g3"), eps_g1: n("eps_g1"), eps_g3: n("eps_g3"), ebitda_g1: n("ebitda_g1"), fcf_g1: n("fcf_g1"),
  roic: n("roic"), roe: n("roe"), roa: n("roa"), gm: n("gm"), om: n("om"), nm: n("nm"),
  nd_ebitda: n("nd_ebitda"), de: n("de"), current_ratio: n("current_ratio"), fcf_eur: n("fcf_eur"), cash_eur: n("cash_eur"),
  pe: n("pe"), peg: n("peg"), ev_ebitda: n("ev_ebitda"), ps: n("ps"), pfcf: n("pfcf"),
  /** Grandeurs de base (devise des comptes) pour recalculer la valorisation quand seul le cours change. */
  base: jsonb("base"),
  fin_end: date("fin_end"),
  source: text("source"),
  fin_at: timestamp("fin_at", { withTimezone: true }),
  price_at: timestamp("price_at", { withTimezone: true }),
  claimed_at: timestamp("claimed_at", { withTimezone: true }),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
});

export const savedScreens = pgTable("saved_screens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  name: text("name").notNull(),
  filter: jsonb("filter").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const screenHistory = pgTable("screen_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  filter: jsonb("filter").notNull(),
  total: integer("total").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const SCREENER_DDL = [
  `CREATE TABLE IF NOT EXISTS screener_rows (
    symbol text PRIMARY KEY, name text NOT NULL, sector text, industry text, country text, exchange text, currency text NOT NULL, size integer NOT NULL DEFAULT 0,
    price double precision, change_pct double precision, mcap double precision, mcap_eur double precision, fx_eur double precision,
    rev_g1 double precision, rev_g3 double precision, eps_g1 double precision, eps_g3 double precision, ebitda_g1 double precision, fcf_g1 double precision,
    roic double precision, roe double precision, roa double precision, gm double precision, om double precision, nm double precision,
    nd_ebitda double precision, de double precision, current_ratio double precision, fcf_eur double precision, cash_eur double precision,
    pe double precision, peg double precision, ev_ebitda double precision, ps double precision, pfcf double precision,
    base jsonb, fin_end date, source text, fin_at timestamptz, price_at timestamptz, claimed_at timestamptz, attempts integer NOT NULL DEFAULT 0, error text)`,
  `CREATE INDEX IF NOT EXISTS screener_rows_fin_idx ON screener_rows (fin_at)`,
  `CREATE INDEX IF NOT EXISTS screener_rows_mcap_idx ON screener_rows (mcap_eur)`,
  `CREATE TABLE IF NOT EXISTS saved_screens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, name text NOT NULL, filter jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS saved_screens_user_idx ON saved_screens (user_id)`,
  `CREATE TABLE IF NOT EXISTS screen_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, filter jsonb NOT NULL, total integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS screen_history_user_idx ON screen_history (user_id, created_at)`,
];
