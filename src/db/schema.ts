import { boolean, integer, pgTable, text, timestamp, numeric, date, uuid, index, pgEnum, jsonb } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  // Abonnement (Stripe) : formule, période, statut et fin de la période payée.
  plan: text("plan"),
  planPeriod: text("plan_period"),
  subStatus: text("sub_status"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  phone: text("phone"),
  /** Premium offert par l'admin, sans paiement Stripe. */
  premiumGranted: boolean("premium_granted").notNull().default(false),
  /** Dernière visite de « Notre portefeuille » : les mouvements plus récents sont signalés comme nouveaux. */
  liveSeenAt: timestamp("live_seen_at", { withTimezone: true }),
  /** Reçoit un e-mail à chaque mouvement de « Notre portefeuille » (Premium). */
  liveEmail: boolean("live_email").notNull().default(true),
  /** Accès au chat « Scale » de la Communauté, donné à la main depuis l'admin. */
  scaleMember: boolean("scale_member").notNull().default(false),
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

export const callStatus = pgEnum("call_status", ["open", "closed"]);

/** « Calls » : actions présentées par le conseiller à ses clients, avec la thèse et le suivi de performance. */
export const calls = pgTable(
  "calls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    title: text("title").notNull(),
    thesis: text("thesis").notNull(),
    entryPrice: numeric("entry_price", { precision: 20, scale: 6, mode: "number" }).notNull(),
    targetPrice: numeric("target_price", { precision: 20, scale: 6, mode: "number" }),
    currency: text("currency").notNull(),
    horizon: text("horizon"),
    status: callStatus("status").notNull().default("open"),
    exitPrice: numeric("exit_price", { precision: 20, scale: 6, mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /** Année pour laquelle ce call est « notre #1 stock pick » (un seul par année). */
    pickYear: integer("pick_year"),
    /** « auto » = stock pick du jour choisi par le filtre de la méthode (cron 9 h), « manual » = publié par le conseiller. */
    source: text("source").notNull().default("manual"),
    /** Instantané de l'analyse financière au moment du pick (croissance, marges, FCF, dilution, critères validés). */
    analysis: jsonb("analysis"),
    /** Rédaction du conseiller pour l'onglet « Notre analyse » (sinon texte tiré des données). */
    opinion: text("opinion"),
    risks: text("risks"),
    opportunities: text("opportunities"),
    /** Conviction rédigée par l'IA (forte, moderee, faible), sa phrase de synthèse et les articles consultés. */
    conviction: text("conviction"),
    verdict: text("verdict"),
    sources: jsonb("sources"),
    /** Dernière rédaction par l'IA avec recherche web (null : jamais, à refaire). */
    aiAt: timestamp("ai_at", { withTimezone: true }),
  },
  (t) => [index("calls_created_idx").on(t.createdAt)],
);

export type Call = typeof calls.$inferSelect;

/** Top Pick de la semaine, choisi automatiquement chaque lundi par la méthode (cron). */
export const weeklyPicks = pgTable("weekly_picks", {
  id: uuid("id").primaryKey().defaultRandom(),
  symbol: text("symbol").notNull(),
  name: text("name").notNull(),
  logo: text("logo"),
  title: text("title").notNull(),
  entryPrice: numeric("entry_price", { precision: 20, scale: 6, mode: "number" }).notNull(),
  currency: text("currency").notNull(),
  pickedAt: timestamp("picked_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("weekly_picks_at_idx").on(t.pickedAt)]);

export const tradeSide = pgEnum("trade_side", ["buy", "sell"]);

/** « Notre portefeuille » : les achats et ventes réels de Scale Investor, publiés en direct aux clients Premium. */
export const liveTrades = pgTable(
  "live_trades",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    side: tradeSide("side").notNull(),
    quantity: numeric("quantity", { precision: 20, scale: 8, mode: "number" }).notNull(),
    price: numeric("price", { precision: 20, scale: 6, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("live_trades_created_idx").on(t.createdAt)],
);
export type LiveTrade = typeof liveTrades.$inferSelect;

/** Abonnements aux notifications push (Web Push) : un par navigateur ou appareil. */
export const pushSubs = pgTable(
  "push_subs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_subs_user_idx").on(t.userId)],
);

/** Réglages internes de l'app (ex. clés VAPID générées au premier usage). */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const chatRoom = pgEnum("chat_room", ["commun", "scale"]);

/** Communauté : messages des salons de discussion (commun et Scale). */
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    room: chatRoom("room").notNull(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("chat_messages_room_idx").on(t.room, t.createdAt)],
);
export type ChatMessage = typeof chatMessages.$inferSelect;
