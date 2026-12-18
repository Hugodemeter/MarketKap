/**
 * Critères du screener, partagés entre le serveur (requêtes SQL) et le navigateur (formulaire, tableau).
 * Chaque critère numérique correspond à une colonne de la table `screener_rows`, calculée avec les mêmes
 * définitions que l'onglet Ratios des fiches (alignées sur Stock Analysis).
 */

export type Unit = "pct" | "x" | "eur" | "years";
export type Group = "growth" | "profit" | "health" | "valuation" | "market";

export type NumField = {
  key: string;
  label: string;
  short: string;
  group: Group;
  unit: Unit;
  /** Colonne SQL. */
  col: string;
  /** Explication affichée au survol (définition exacte). */
  help: string;
  /** Faux : la donnée n'existe pas en source gratuite ; le critère est visible mais désactivé. */
  available?: boolean;
};

export const GROUPS: { key: Group; label: string }[] = [
  { key: "growth", label: "Croissance" },
  { key: "profit", label: "Rentabilité" },
  { key: "health", label: "Solidité financière" },
  { key: "valuation", label: "Valorisation" },
  { key: "market", label: "Marché" },
];

export const NUM_FIELDS: NumField[] = [
  { key: "revG1", label: "Croissance du CA (12 m, sur un an)", short: "Crois. CA", group: "growth", unit: "pct", col: "rev_g1", help: "Chiffre d'affaires des 12 derniers mois comparé aux 12 mois précédents." },
  { key: "revG3", label: "Croissance du CA (3 ans, par an)", short: "CA 3 ans", group: "growth", unit: "pct", col: "rev_g3", help: "Croissance annuelle moyenne du chiffre d'affaires sur les 3 derniers exercices." },
  { key: "epsG1", label: "Croissance du BPA (12 m, sur un an)", short: "Crois. BPA", group: "growth", unit: "pct", col: "eps_g1", help: "BPA dilué des 12 derniers mois comparé aux 12 mois précédents (BPA précédent positif)." },
  { key: "epsG3", label: "Croissance du BPA (3 ans, par an)", short: "BPA 3 ans", group: "growth", unit: "pct", col: "eps_g3", help: "Croissance annuelle moyenne du BPA dilué sur 3 exercices (BPA positifs aux deux bouts)." },
  { key: "ebitdaG1", label: "Croissance de l'EBITDA (12 m, sur un an)", short: "Crois. EBITDA", group: "growth", unit: "pct", col: "ebitda_g1", help: "EBITDA des 12 derniers mois comparé aux 12 mois précédents." },
  { key: "fcfG1", label: "Croissance du FCF (12 m, sur un an)", short: "Crois. FCF", group: "growth", unit: "pct", col: "fcf_g1", help: "Free cash flow des 12 derniers mois comparé aux 12 mois précédents (FCF précédent positif)." },

  { key: "roic", label: "ROIC", short: "ROIC", group: "profit", unit: "pct", col: "roic", help: "Résultat opérationnel après impôt / (capitaux propres + dette nette), 12 derniers mois." },
  { key: "roe", label: "ROE", short: "ROE", group: "profit", unit: "pct", col: "roe", help: "Résultat net / capitaux propres moyens sur un an." },
  { key: "roa", label: "ROA", short: "ROA", group: "profit", unit: "pct", col: "roa", help: "Résultat net / actif total moyen sur un an." },
  { key: "gm", label: "Marge brute", short: "Marge brute", group: "profit", unit: "pct", col: "gm", help: "Marge brute / chiffre d'affaires, 12 derniers mois." },
  { key: "om", label: "Marge opérationnelle", short: "Marge op.", group: "profit", unit: "pct", col: "om", help: "Résultat opérationnel / chiffre d'affaires, 12 derniers mois." },
  { key: "nm", label: "Marge nette", short: "Marge nette", group: "profit", unit: "pct", col: "nm", help: "Résultat net / chiffre d'affaires, 12 derniers mois." },

  { key: "ndEbitda", label: "Dette nette / EBITDA", short: "DN/EBITDA", group: "health", unit: "x", col: "nd_ebitda", help: "Dette nette (loyers compris, moins trésorerie et placements) / EBITDA des 12 derniers mois. Négatif = trésorerie nette." },
  { key: "de", label: "Dette / capitaux propres", short: "Dette/CP", group: "health", unit: "x", col: "de", help: "Dette totale (loyers compris) / capitaux propres." },
  { key: "currentRatio", label: "Liquidité générale", short: "Liquidité", group: "health", unit: "x", col: "current_ratio", help: "Actif courant / passif courant." },
  { key: "fcf", label: "Free cash flow (12 m)", short: "FCF", group: "health", unit: "eur", col: "fcf_eur", help: "Flux de trésorerie d'exploitation − investissements, 12 derniers mois, converti en euros." },
  { key: "cash", label: "Trésorerie et placements", short: "Trésorerie", group: "health", unit: "eur", col: "cash_eur", help: "Trésorerie + placements à court terme du dernier bilan, convertis en euros." },

  { key: "pe", label: "PER", short: "PER", group: "valuation", unit: "x", col: "pe", help: "Cours / BPA dilué des 12 derniers mois (BPA positif)." },
  { key: "fpe", label: "PER prévisionnel", short: "PER prév.", group: "valuation", unit: "x", col: "fpe", help: "Nécessite les estimations des analystes, indisponibles en source gratuite.", available: false },
  { key: "peg", label: "PEG", short: "PEG", group: "valuation", unit: "x", col: "peg", help: "PER / croissance annuelle du BPA sur 5 ans (en %), comme l'onglet Ratios. Vide si la croissance est négative." },
  { key: "evEbitda", label: "VE / EBITDA", short: "VE/EBITDA", group: "valuation", unit: "x", col: "ev_ebitda", help: "Valeur d'entreprise (capitalisation + dette nette) / EBITDA des 12 derniers mois." },
  { key: "ps", label: "Cours / ventes", short: "P/S", group: "valuation", unit: "x", col: "ps", help: "Capitalisation / chiffre d'affaires des 12 derniers mois." },
  { key: "pfcf", label: "Cours / FCF", short: "P/FCF", group: "valuation", unit: "x", col: "pfcf", help: "Capitalisation / free cash flow des 12 derniers mois (FCF positif)." },

  { key: "mcap", label: "Capitalisation", short: "Capi.", group: "market", unit: "eur", col: "mcap_eur", help: "Cours × actions en circulation, convertie en euros au taux du jour." },
];

export const FIELD = Object.fromEntries(NUM_FIELDS.map((f) => [f.key, f])) as Record<string, NumField>;

/** Critères par liste de valeurs (pays, secteur, industrie, place de cotation). */
export type CatKey = "country" | "sector" | "industry" | "exchange";
export const CAT_FIELDS: { key: CatKey; label: string; col: string }[] = [
  { key: "country", label: "Pays", col: "country" },
  { key: "sector", label: "Secteur", col: "sector" },
  { key: "industry", label: "Industrie", col: "industry" },
  { key: "exchange", label: "Place de cotation", col: "exchange" },
];

/** Une condition : bornes min/max sur un critère numérique, ou liste de valeurs acceptées. Les % sont en fraction (0,15 = 15 %). */
export type Cond =
  | { kind: "num"; field: string; min?: number | null; max?: number | null }
  | { kind: "cat"; field: CatKey; values: string[] };

/**
 * Filtre complet : chaque groupe est une liste de conditions combinées par ET ;
 * les groupes sont combinés par OU (« ce groupe OU cet autre groupe »).
 */
export type Filter = { groups: Cond[][]; q?: string };

export type SortKey = string; // clé d'un critère numérique, ou « name »
export type Query = Filter & { sort?: SortKey; dir?: "asc" | "desc"; page?: number };

/** Colonnes du tableau de résultats. */
export const COLUMNS = ["mcap", "revG1", "epsG1", "roic", "pe", "peg", "ndEbitda"] as const;

export type ResultRow = {
  symbol: string; name: string; logo?: string; sector: string | null; country: string | null; exchange: string | null; currency: string;
  price: number | null; changePct: number | null; finEnd: string | null;
  values: Record<string, number | null>;
};

export type Result = {
  rows: ResultRow[]; total: number; page: number; pageSize: number;
  /** Actions analysées / total de l'univers, et date des données les plus anciennes et les plus récentes. */
  coverage: { done: number; universe: number; stale: number; pricesAt: string | null; fundamentalsAt: string | null };
  limited: boolean;
};

export const PAGE_SIZE = 50;
export const FREE = { maxConds: 2, maxRows: 25 };

export const countConds = (f: Filter) => f.groups.reduce((s, g) => s + g.length, 0);

/** Exemple de la demande : ROIC > 15 %, BPA > 12 %/an, DN/EBITDA < 3, PEG < 1,5, capitalisation > 500 M€. */
export const PRESETS: { key: string; name: string; desc: string; filter: Filter }[] = [
  { key: "qualite", name: "Qualité à prix raisonnable", desc: "ROIC > 15 %, BPA > 12 %/an, DN/EBITDA < 3, PEG < 1,5, capi. > 500 M€", filter: { groups: [[
    { kind: "num", field: "roic", min: 0.15 }, { kind: "num", field: "epsG3", min: 0.12 }, { kind: "num", field: "ndEbitda", max: 3 },
    { kind: "num", field: "peg", max: 1.5 }, { kind: "num", field: "mcap", min: 500e6 },
  ]] } },
  { key: "croissance", name: "Forte croissance rentable", desc: "CA > 20 % sur un an, marge op. > 10 %, FCF positif", filter: { groups: [[
    { kind: "num", field: "revG1", min: 0.2 }, { kind: "num", field: "om", min: 0.1 }, { kind: "num", field: "fcf", min: 0 },
  ]] } },
  { key: "methode", name: "Méthode Scale", desc: "CA > 15 %/an sur 3 ans, capi. 1 à 20 Md€, FCF positif", filter: { groups: [[
    { kind: "num", field: "revG3", min: 0.15 }, { kind: "num", field: "mcap", min: 1e9, max: 20e9 }, { kind: "num", field: "fcf", min: 0 },
  ]] } },
  { key: "solide", name: "Bilan solide", desc: "Trésorerie nette, liquidité > 1,5, ROE > 15 %", filter: { groups: [[
    { kind: "num", field: "ndEbitda", max: 0 }, { kind: "num", field: "currentRatio", min: 1.5 }, { kind: "num", field: "roe", min: 0.15 },
  ]] } },
];

/** Noms de pays en français (le référentiel est en anglais). */
const COUNTRY_FR: Record<string, string> = {
  "United States": "États-Unis", "United Kingdom": "Royaume-Uni", France: "France", Canada: "Canada", Sweden: "Suède", China: "Chine",
  Germany: "Allemagne", Italy: "Italie", Switzerland: "Suisse", Japan: "Japon", Spain: "Espagne", Norway: "Norvège", Israel: "Israël",
  Netherlands: "Pays-Bas", "Hong Kong": "Hong Kong", Belgium: "Belgique", Singapore: "Singapour", Australia: "Australie", Finland: "Finlande",
  Ireland: "Irlande", Denmark: "Danemark", Luxembourg: "Luxembourg", Austria: "Autriche", Bermuda: "Bermudes", Brazil: "Brésil", Portugal: "Portugal",
  "Cayman Islands": "Îles Caïmans", Greece: "Grèce", Taiwan: "Taïwan", Poland: "Pologne", Guernsey: "Guernesey", Mexico: "Mexique", Jersey: "Jersey",
  Malaysia: "Malaisie", "South Korea": "Corée du Sud", Argentina: "Argentine", Cyprus: "Chypre", "South Africa": "Afrique du Sud", India: "Inde",
  "United Arab Emirates": "Émirats arabes unis", Monaco: "Monaco", "New Zealand": "Nouvelle-Zélande", Chile: "Chili", Peru: "Pérou", Colombia: "Colombie",
  Uruguay: "Uruguay", Malta: "Malte", Macau: "Macao", "Czech Republic": "Tchéquie", Kazakhstan: "Kazakhstan", Liechtenstein: "Liechtenstein",
  Iceland: "Islande", Indonesia: "Indonésie", "Isle of Man": "Île de Man", "Faroe Islands": "Îles Féroé", "Puerto Rico": "Porto Rico", Panama: "Panama",
  Philippines: "Philippines", Turkey: "Turquie", "British Virgin Islands": "Îles Vierges britanniques", Bahamas: "Bahamas", Thailand: "Thaïlande",
  Gibraltar: "Gibraltar", "Costa Rica": "Costa Rica", Jordan: "Jordanie", Cambodia: "Cambodge",
};
export const countryFr = (c: string) => COUNTRY_FR[c] ?? c;

/** Affichage d'une valeur selon son unité. */
export function fmtValue(v: number | null | undefined, unit: Unit): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const nf = (d: number) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  if (unit === "pct") return nf(1).format(v * 100).replace(/^-0,0$/, "0,0") + " %";
  if (unit === "x" || unit === "years") return nf(1).format(v).replace(/^-0,0$/, "0,0") + (unit === "years" ? " ans" : "");
  const a = Math.abs(v);
  const [n, u] = a >= 1e12 ? [v / 1e12, " Bn €"] : a >= 1e9 ? [v / 1e9, " Md €"] : a >= 1e6 ? [v / 1e6, " M €"] : a >= 1e3 ? [v / 1e3, " k €"] : [v, " €"];
  return nf(Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2).format(n) + u;
}

/** Saisie utilisateur → valeur interne (les % sont saisis en %, les montants en millions d'euros). */
export const toInternal = (v: number, unit: Unit) => (unit === "pct" ? v / 100 : unit === "eur" ? v * 1e6 : v);
export const toInput = (v: number, unit: Unit) => (unit === "pct" ? +(v * 100).toFixed(4) : unit === "eur" ? +(v / 1e6).toFixed(4) : v);
export const inputSuffix = (unit: Unit) => (unit === "pct" ? "%" : unit === "eur" ? "M €" : unit === "years" ? "ans" : "x");

/** Validation légère d'un filtre reçu du navigateur. */
export function sanitize(input: unknown): Query {
  const o = (input ?? {}) as Record<string, unknown>;
  const groups: Cond[][] = [];
  const rawGroups = Array.isArray(o.groups) ? o.groups.slice(0, 6) : [];
  for (const g of rawGroups) {
    if (!Array.isArray(g)) continue;
    const conds: Cond[] = [];
    for (const c of g.slice(0, 20) as Record<string, unknown>[]) {
      if (c?.kind === "num" && typeof c.field === "string" && FIELD[c.field] && FIELD[c.field].available !== false) {
        const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
        const min = n(c.min), max = n(c.max);
        if (min != null || max != null) conds.push({ kind: "num", field: c.field, min, max });
      } else if (c?.kind === "cat" && CAT_FIELDS.some((f) => f.key === c.field) && Array.isArray(c.values)) {
        const values = (c.values as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 80);
        if (values.length) conds.push({ kind: "cat", field: c.field as CatKey, values });
      }
    }
    if (conds.length) groups.push(conds);
  }
  const sort = typeof o.sort === "string" && (o.sort === "name" || (FIELD[o.sort] && FIELD[o.sort].available !== false)) ? o.sort : "mcap";
  const dir = o.dir === "asc" ? "asc" : "desc";
  const page = typeof o.page === "number" && o.page >= 1 ? Math.floor(o.page) : 1;
  const q = typeof o.q === "string" ? o.q.slice(0, 60) : "";
  return { groups, sort, dir, page, q };
}
