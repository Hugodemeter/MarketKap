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
export type NewsItem = { title: string; date: string; summary: string; url?: string; source?: string };

export type Period = "annual" | "quarter";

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
  /** Taux de change : 1 unité de `from` vaut N unités de `to`. */
  fx(from: string, to: string): Promise<number>;
}
