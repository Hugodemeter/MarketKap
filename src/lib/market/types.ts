export type SearchHit = { symbol: string; name: string; exchange: string; currency: string };

export type Profile = {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  sector: string;
  industry: string;
  country: string;
  description: string;
  website?: string;
  logo?: string;
};

export type Quote = {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePct: number; // 0.0123 = +1,23 %
  marketCap: number;
  yearHigh: number;
  yearLow: number;
  currency: string;
};

/** Barre journalière, date au format AAAA-MM-JJ. */
export type Bar = { time: string; open: number; high: number; low: number; close: number; volume: number };

/** Un exercice annuel. Montants dans la devise de publication, en unités (pas en millions). */
export type AnnualFinancials = {
  year: number;
  /** Libellé de la période : « 2024 » ou « T3 2025 » en trimestriel. */
  label?: string;
  /** Date de clôture (AAAA-MM-JJ) quand la source la donne : choisit le bon taux de change. */
  end?: string;
  revenue: number;
  grossProfit: number;
  operatingIncome: number;
  netIncome: number;
  eps: number;
  sharesOut: number;
  operatingCashFlow: number;
  capex: number; // négatif
  freeCashFlow: number;
  dividendsPaid: number; // positif
  buybacks: number; // positif
  cash: number;
  totalDebt: number;
  totalEquity: number;
};

/** Article d'actualité lié à une entreprise. */
export type NewsItem = { title: string; date: string; summary: string; url?: string; source?: string; image?: string; time?: number };

/** Une publication de résultats trimestriels : estimations du consensus et chiffres réels (null si à venir). */
export type Earning = { period: string; date: string; when?: string; epsEst: number | null; epsAct: number | null; revEst: number | null; revAct: number | null; /** Taux de change appliqué, pour comparer deux trimestres sans l'effet du change. */ fx?: number };

/** Chiffres clés de marché et d'analystes (hors comptes). */
export type KeyStats = {
  forwardPE: number | null;
  peg: number | null;
  targetPrice: number | null;
  analysts: number | null;
  rating?: string;
  earnings: Earning[]; // du plus ancien au plus récent, trimestres à venir compris
  employees: number | null;
  ceo?: string;
  hq?: string;
  ipo?: string;
};

/** Ligne d'un état financier ; `values` aligné sur `Statements.labels`. */
export type StatementLine = { key: string; label: string; values: (number | null)[]; kind?: "money" | "ps" | "shares"; strong?: boolean };
/** `ends` : date de clôture de chaque période (AAAA-MM-JJ), pour prendre le cours du bon jour (exercices décalés). */
/** `currency` : devise de publication des comptes (peut différer de la devise de cotation, ex. MicroAlgo publie en yuans, cote en dollars). */
export type Statements = { labels: string[]; ends?: string[]; currency?: string | null; /** Pour une colonne TTM : les 12 mois précédents. */ prev?: Statements | null; income: StatementLine[]; balance: StatementLine[]; cashflow: StatementLine[] };

/** « ttm » : 12 derniers mois (somme des 4 derniers trimestres, ou série « trailing » de Yahoo) et dernier bilan publié. */
export type Period = "annual" | "quarter" | "ttm";

export interface MarketProvider {
  readonly id: "eodhd" | "fmp" | "catalog" | "demo";
  search(query: string): Promise<SearchHit[]>;
  featured(): Promise<string[]>;
  /** URL du logo, sans appel réseau (l'interface retombe sur les initiales si l'image manque). */
  logo(symbol: string): string | undefined;
  /** Univers analysé par l'Explorer (plus large que `featured`). */
  universe(): Promise<string[]>;
  /** Actualités récentes, de la plus récente à la plus ancienne. */
  news(symbol: string): Promise<NewsItem[]>;
  profile(symbol: string): Promise<Profile | null>;
  quotes(symbols: string[]): Promise<Quote[]>;
  history(symbol: string, years?: number): Promise<Bar[]>;
  /** Comptes du plus ancien au plus récent ; en trimestriel, montants du trimestre (pas cumulés). */
  financials(symbol: string, period?: Period): Promise<AnnualFinancials[]>;
  /** Chiffres clés d'analystes et calendrier des résultats (facultatif selon la source). */
  keyStats?(symbol: string): Promise<KeyStats | null>;
  /** États financiers complets, ligne par ligne (facultatif selon la source). */
  statements?(symbol: string, period?: Period): Promise<Statements | null>;
  /** Taux de change : 1 unité de `from` vaut N unités de `to`. */
  fx(from: string, to: string): Promise<number>;
}
