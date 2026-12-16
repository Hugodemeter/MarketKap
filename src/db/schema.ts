import { pgTable, text, timestamp, numeric, date, uuid, index, pgEnum } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // hash SHA-256 du jeton stocké dans le cookie
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const portfolios = pgTable(
  "portfolios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("portfolios_user_idx").on(t.userId)],
);

export const txType = pgEnum("tx_type", ["buy", "sell"]);

/** Les positions sont recalculées à partir de l'historique des transactions. */
export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    portfolioId: uuid("portfolio_id").notNull().references(() => portfolios.id, { onDelete: "cascade" }),
    symbol: text("symbol").notNull(),
    type: txType("type").notNull(),
    quantity: numeric("quantity", { precision: 20, scale: 8, mode: "number" }).notNull(),
    price: numeric("price", { precision: 20, scale: 6, mode: "number" }).notNull(),
    fees: numeric("fees", { precision: 20, scale: 6, mode: "number" }).notNull().default(0),
    currency: text("currency").notNull(),
    tradeDate: date("trade_date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("transactions_portfolio_idx").on(t.portfolioId)],
);

export type Transaction = typeof transactions.$inferSelect;
export type Portfolio = typeof portfolios.$inferSelect;
