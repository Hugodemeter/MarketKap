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
  { key: "unusual", label: "Éléments exceptionnels" },
  { key: "pretax", label: "Résultat avant impôt" },
  { key: "incomeTax", label: "Impôt sur les bénéfices" },
  { key: "continuing", label: "Résultat des activités poursuivies" },
  { key: "minority", label: "Part des minoritaires" },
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
  { key: "leases", label: "Dettes locatives (loyers)" },
  { key: "totalDebt", label: "Dette totale (loyers compris)", strong: true },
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

const neg = (a?: Series) => a?.map((x) => (x == null ? null : -x));
/** Somme ligne à ligne en ignorant les trous ; null si aucune série n'a de valeur à cette date. `base` fixe les dates où le résultat existe. */
function sum(list: (Series | undefined)[], base?: Series): Series | undefined {
  const ok = list.filter((x): x is Series => !!x && x.some((v) => v != null));
  if (!ok.length) return undefined;
  const n = Math.max(...ok.map((x) => x.length));
  return Array.from({ length: n }, (_, i) => {
    if (base && base[i] == null) return null;
    const vals = ok.map((x) => x[i]).filter((v): v is number => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
  });
}

/** Complète les lignes dérivables (marge brute, EBITDA, FCF, dette nette…) quand la source ne les publie pas. */
function derive(get: Get): Get {
  const memo = new Map<string, Series | undefined>();
  const g: Get = (k) => {
    if (memo.has(k)) return memo.get(k);
    let s = get(k);
    if (!has(s)) {
      if (k === "grossProfit") s = combine(get("revenue"), get("costOfRevenue"), (a, b) => a - Math.abs(b));

      else if (k === "sga") { const a = get("sm"), b = get("ga"); if (has(a) && has(b)) s = combine(a, b, (x, y) => x + y); }
      else if (k === "fcf") s = combine(get("ocf"), get("capex"), (a, b) => a - Math.abs(b));
      else if (k === "leases") {
        // Total publié de chaque type de loyer, sinon somme de ses parts courante et non courante.
        // Période par période : le total n'est souvent publié qu'en fin d'exercice, ses parts tous les trimestres.
        const fill = (a?: Series, b?: Series) => (has(a) ? a!.map((v, i) => v ?? b?.[i] ?? null) : b);
        const op = fill(get("leaseOp"), sum([get("leaseCur"), get("leaseLong")]));
        const fi = fill(get("leaseFin"), sum([get("finLeaseCur"), get("finLeaseLong")]));
        s = sum([op, fi]);
      }
      else if (k === "totalDebt") s = sum([g("shortDebt"), g("longDebt"), g("leases")]);
      else if (k === "nonCurrentAssets") s = combine(get("totalAssets"), get("currentAssets"), (a, b) => a - b);
      else if (k === "nonCurrentLiabilities") s = combine(get("totalLiabilities"), get("currentLiabilities"), (a, b) => a - b);
      else if (k === "cfNetIncome") s = get("netIncome");
    }
    // Charges d'exploitation : années non publiées = marge brute − résultat opérationnel.
    if (k === "opex") { const c = combine(g("grossProfit"), get("operatingIncome"), (a, b) => a - b); if (has(c)) s = s ? s.map((v, i) => v ?? c![i] ?? null) : c; }
    // EBITDA comme Stock Analysis : résultat opérationnel + amortissements (la série « EBITDA » des sources part souvent d'un autre résultat).
    if (k === "ebitda") { const c = combine(get("operatingIncome"), has(get("da")) ? get("da") : get("cfDa"), (a, b) => a + Math.abs(b)); if (has(c)) s = c; }
    // Nombre d'actions : une année sans rapport avec les suivantes (regroupement d'actions non retraité, ×20 ou plus) est écartée.
    if ((k === "sharesBasic" || k === "sharesDiluted" || k === "sharesOut") && s) {
      const ref = [...s].reverse().find((v) => v != null && v > 0);
      if (ref) s = s.map((v) => (v != null && (v <= 0 || ref / v > 20 || v / ref > 20) ? null : v));
    }
    // Dette nette : toujours recalculée comme Stock Analysis (dette totale, loyers compris, − trésorerie − placements à court terme).
    if (k === "netDebt") { const d = g("totalDebt"); s = d ? sum([d, neg(g("cash")), neg(g("shortInvest"))], d) : undefined; }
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
export function buildStatements(labels: string[], get: Get, extras: Partial<Record<"income" | "balance" | "cashflow", StatementLine[]>> = {}, ends?: string[]): Statements {
  const g = derive(get);
  return { labels, ends, income: section(INCOME, g, extras.income), balance: section(BALANCE, g, extras.balance), cashflow: section(CASHFLOW, g, extras.cashflow) };
}

/**
 * 12 derniers mois à partir des états trimestriels : flux = somme des 4 derniers trimestres (les 4 doivent exister),
 * bilan = dernier trimestre publié. Null s'il manque des trimestres.
 */
export function ttmFrom(q: Statements | null | undefined): Statements | null {
  if (!q || q.labels.length < 4) return null;
  const n = q.labels.length;
  const flow = (l: StatementLine): StatementLine | null => {
    const last4 = l.values.slice(n - 4);
    if (l.kind === "shares") return last4[3] == null ? null : { ...l, values: [last4[3]] };
    if (last4.some((v) => v == null)) return null;
    return { ...l, values: [last4.reduce((a, b) => a! + b!, 0)] };
  };
  const stock = (l: StatementLine): StatementLine | null => (l.values[n - 1] == null ? null : { ...l, values: [l.values[n - 1]] });
  const keep = (a: (StatementLine | null)[]) => a.filter((x): x is StatementLine => !!x);
  const cut = (x: Statements): Statements => ({ ...x, labels: x.labels.slice(0, n - 4), ends: x.ends?.slice(0, n - 4), income: x.income.map((l) => ({ ...l, values: l.values.slice(0, n - 4) })), balance: x.balance.map((l) => ({ ...l, values: l.values.slice(0, n - 4) })), cashflow: x.cashflow.map((l) => ({ ...l, values: l.values.slice(0, n - 4) })) });
  return { labels: ["12 m"], ends: q.ends ? [q.ends[n - 1]] : undefined, currency: q.currency, prev: n >= 8 ? ttmFrom(cut(q)) : null, income: keep(q.income.map(flow)), balance: keep(q.balance.map(stock)), cashflow: keep(q.cashflow.map(flow)) };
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

/** Dernière colonne d'états (repli quand les 12 derniers mois ne sont pas calculables). */
export function lastColumn(st: Statements): Statements {
  const n = st.labels.length;
  const col = (ls: StatementLine[]) => ls.filter((l) => l.values[n - 1] != null).map((l) => ({ ...l, values: [l.values[n - 1]] }));
  return { labels: [st.labels[n - 1]], ends: st.ends ? [st.ends[n - 1]] : undefined, currency: st.currency, income: col(st.income), balance: col(st.balance), cashflow: col(st.cashflow) };
}

/** Multiplie les montants (pas les nombres d'actions) d'états financiers par un taux de change, 12 mois précédents compris. */
export function convertStatements(st: Statements | null, rate: number, to?: string): Statements | null {
  if (!st || rate === 1) return st;
  const m = (ls: StatementLine[]) => ls.map((l) => (l.kind === "shares" ? l : { ...l, values: l.values.map((v) => (v == null ? v : v * rate)) }));
  return { ...st, currency: to ?? st.currency, prev: convertStatements(st.prev ?? null, rate, to), income: m(st.income), balance: m(st.balance), cashflow: m(st.cashflow) };
}

/** Division (ou regroupement) d'actions : jour d'effet et facteur (10 pour une division par 10). */
export type Split = { date: string; ratio: number };

/**
 * Ramène nombres d'actions et BPA au nombre d'actions d'aujourd'hui. Les comptes déposés à la SEC gardent le BPA de l'époque
 * (Nvidia 2018 : 6,63 $ avant deux divisions), alors que les cours de bourse sont, eux, déjà ajustés.
 * Certaines années sont déjà retraitées par l'entreprise : on remonte donc du plus récent au plus ancien, et on retient
 * le facteur, parmi les divisions postérieures à la période, qui prolonge le mieux le nombre d'actions suivant.
 */
export function adjustSplits(st: Statements, splits: Split[]): Statements {
  const n = st.labels.length, ends = st.ends;
  const list = splits.filter((s) => s.ratio > 0 && s.ratio !== 1 && Number.isFinite(s.ratio)).sort((a, b) => b.date.localeCompare(a.date));
  if (!ends || !list.some((s) => s.date > (ends[0] ?? ""))) return st;
  const ni = line(st, "netIncome"), epsD = line(st, "epsDiluted"), epsB = line(st, "epsBasic");
  const SH = ["sharesDiluted", "sharesBasic", "sharesOut"], shares = SH.map((k) => line(st, k));
  const implied = (e: Series, i: number) => (ni[i] != null && e[i] ? Math.abs(ni[i]! / e[i]!) : null);
  const fS = SH.map(() => Array<number>(n).fill(1)), fE = [Array<number>(n).fill(1), Array<number>(n).fill(1)];
  let ref: number | null = null;
  for (let i = n - 1; i >= 0; i--) {
    const c = [1];
    for (const s of list) if (s.date > ends[i]) c.push(c[c.length - 1] * s.ratio);
    const pick = (v: number | null) => (v == null || v <= 0 || ref == null ? 1 : c.reduce((a, b) => (Math.abs(Math.log((v * b) / ref!)) < Math.abs(Math.log((v * a) / ref!)) ? b : a)));
    const sh = shares.map((x) => x[i]), im = [implied(epsD, i), implied(epsB, i)];
    sh.forEach((v, k) => { fS[k][i] = pick(v); });
    im.forEach((v, k) => { fE[k][i] = pick(v); });
    const next = sh.map((v, k) => (v != null && v > 0 ? v * fS[k][i] : null)).find((v) => v != null) ?? im.map((v, k) => (v == null ? null : v * fE[k][i])).find((v) => v != null);
    if (next != null) ref = next;
  }
  const by = (v: Series, f: number[], up: boolean) => v.map((x, i) => (x == null ? x : up ? x * f[i] : x / f[i]));
  const fix = (ls: StatementLine[]) => ls.map((l) => {
    const k = SH.indexOf(l.key);
    if (k >= 0) return { ...l, values: by(l.values, fS[k], true) };
    return l.key === "epsDiluted" || l.key === "epsBasic" ? { ...l, values: by(l.values, fE[l.key === "epsDiluted" ? 0 : 1], false) } : l;
  });
  return { ...st, income: fix(st.income), balance: fix(st.balance) };
}
