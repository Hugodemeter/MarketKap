import type { StatementLine, Statements } from "./types";

/** Lignes canoniques des trois états financiers, dans l'ordre d'affichage. */
type Def = { key: string; label: string; kind?: StatementLine["kind"]; strong?: boolean };

export const INCOME: Def[] = [
  { key: "revenue", label: "Chiffre d'affaires", strong: true },
  { key: "costOfRevenue", label: "Coût des ventes" },
  { key: "grossProfit", label: "Marge brute", strong: true },
  { key: "rnd", label: "Recherche et développement" },
  { key: "sga", label: "Frais commerciaux, généraux et administratifs" },
  { key: "opex", label: "Charges d'exploitation totales" },
  { key: "operatingIncome", label: "Résultat opérationnel", strong: true },
  { key: "interestIncome", label: "Produits d'intérêts" },
  { key: "interestExpense", label: "Charges d'intérêts" },
  { key: "otherNonOp", label: "Autres produits et charges" },
  { key: "pretax", label: "Résultat avant impôt" },
  { key: "incomeTax", label: "Impôt sur les bénéfices" },
  { key: "netIncome", label: "Résultat net", strong: true },
  { key: "da", label: "Dotations aux amortissements" },
  { key: "ebitda", label: "EBITDA", strong: true },
  { key: "epsBasic", label: "BPA de base", kind: "ps" },
  { key: "epsDiluted", label: "BPA dilué", kind: "ps", strong: true },
  { key: "sharesBasic", label: "Nombre moyen d'actions", kind: "shares" },
  { key: "sharesDiluted", label: "Nombre moyen d'actions dilué", kind: "shares" },
];

export const BALANCE: Def[] = [
  { key: "cash", label: "Trésorerie et équivalents" },
  { key: "shortInvest", label: "Placements à court terme" },
  { key: "receivables", label: "Créances clients" },
  { key: "inventory", label: "Stocks" },
  { key: "otherCurrentAssets", label: "Autres actifs courants" },
  { key: "currentAssets", label: "Actif courant", strong: true },
  { key: "ppe", label: "Immobilisations corporelles" },
  { key: "goodwill", label: "Écarts d'acquisition (goodwill)" },
  { key: "intangibles", label: "Immobilisations incorporelles" },
  { key: "longInvest", label: "Placements à long terme" },
  { key: "nonCurrentAssets", label: "Actif non courant" },
  { key: "totalAssets", label: "Total de l'actif", strong: true },
  { key: "payables", label: "Dettes fournisseurs" },
  { key: "deferredRevenue", label: "Produits constatés d'avance" },
  { key: "shortDebt", label: "Dette à court terme" },
  { key: "currentLiabilities", label: "Passif courant", strong: true },
  { key: "longDebt", label: "Dette à long terme" },
  { key: "nonCurrentLiabilities", label: "Passif non courant" },
  { key: "totalLiabilities", label: "Total des dettes", strong: true },
  { key: "commonStock", label: "Capital social" },
  { key: "retained", label: "Résultats non distribués" },
  { key: "equity", label: "Capitaux propres", strong: true },
  { key: "netDebt", label: "Dette nette" },
  { key: "sharesOut", label: "Actions en circulation", kind: "shares" },
];

export const CASHFLOW: Def[] = [
  { key: "cfNetIncome", label: "Résultat net" },
  { key: "cfDa", label: "Amortissements" },
  { key: "sbc", label: "Rémunération en actions" },
  { key: "workingCapital", label: "Variation du besoin en fonds de roulement" },
  { key: "ocf", label: "Flux de trésorerie d'exploitation", strong: true },
  { key: "capex", label: "Investissements (capex)" },
  { key: "acquisitions", label: "Acquisitions" },
  { key: "investPurchases", label: "Achats de placements" },
  { key: "investSales", label: "Cessions de placements" },
  { key: "icf", label: "Flux de trésorerie d'investissement", strong: true },
  { key: "debtIssued", label: "Émission de dette" },
  { key: "debtRepaid", label: "Remboursement de dette" },
  { key: "stockIssued", label: "Émission d'actions" },
  { key: "buybacks", label: "Rachats d'actions" },
  { key: "dividends", label: "Dividendes versés" },
  { key: "fcfFin", label: "Flux de trésorerie de financement", strong: true },
  { key: "netChange", label: "Variation de la trésorerie" },
  { key: "fcf", label: "Free cash flow", strong: true },
];

type Series = (number | null)[];
type Get = (key: string) => Series | undefined;

const has = (s?: Series) => !!s && s.some((v) => v != null && v !== 0);
const combine = (a: Series | undefined, b: Series | undefined, f: (x: number, y: number) => number): Series | undefined =>
  a && b ? a.map((x, i) => (x != null && b[i] != null ? f(x, b[i]!) : null)) : undefined;

/** Complète les lignes dérivables (marge brute, EBITDA, FCF, dette nette…) quand la source ne les publie pas. */
function derive(get: Get): Get {
  const memo = new Map<string, Series | undefined>();
  const g: Get = (k) => {
    if (memo.has(k)) return memo.get(k);
    let s = get(k);
    if (!has(s)) {
      if (k === "grossProfit") s = combine(get("revenue"), get("costOfRevenue"), (a, b) => a - Math.abs(b));
      else if (k === "ebitda") s = combine(get("operatingIncome"), get("da") ?? get("cfDa"), (a, b) => a + Math.abs(b));
      else if (k === "fcf") s = combine(get("ocf"), get("capex"), (a, b) => a - Math.abs(b));
      else if (k === "netDebt") {
        const debt = combine(get("shortDebt") ?? get("shortDebt"), get("longDebt"), (a, b) => a + b) ?? get("longDebt");
        s = combine(debt, get("cash"), (a, b) => a - b);
      } else if (k === "nonCurrentAssets") s = combine(get("totalAssets"), get("currentAssets"), (a, b) => a - b);
      else if (k === "nonCurrentLiabilities") s = combine(get("totalLiabilities"), get("currentLiabilities"), (a, b) => a - b);
      else if (k === "cfNetIncome") s = get("netIncome");
    }
    memo.set(k, s);
    return s;
  };
  return g;
}

function section(defs: Def[], get: Get, extras: StatementLine[] = []): StatementLine[] {
  const out: StatementLine[] = [];
  for (const d of defs) {
    const v = get(d.key);
    if (has(v)) out.push({ ...d, values: v! });
  }
  return [...out, ...extras.filter((e) => has(e.values))];
}

/** Assemble les trois états à partir d'un accès par clé canonique, plus d'éventuelles lignes supplémentaires propres à la source. */
export function buildStatements(labels: string[], get: Get, extras: Partial<Record<"income" | "balance" | "cashflow", StatementLine[]>> = {}): Statements {
  const g = derive(get);
  return { labels, income: section(INCOME, g, extras.income), balance: section(BALANCE, g, extras.balance), cashflow: section(CASHFLOW, g, extras.cashflow) };
}

/** Valeur d'une ligne d'un état par clé (null si absente). */
export function line(st: Statements | null | undefined, key: string): Series {
  if (!st) return [];
  for (const s of [st.income, st.balance, st.cashflow]) {
    const l = s.find((x) => x.key === key);
    if (l) return l.values;
  }
  return st.labels.map(() => null);
}

/** « totalCashFromOperatingActivities » → « Total cash from operating activities ». */
export function humanize(k: string) {
  const s = k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
