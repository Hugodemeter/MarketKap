import "server-only";
import type { AnnualFinancials, Statements } from "./types";
import { buildStatements } from "./statements";

/**
 * Comptes annuels des sociétés américaines depuis l'API publique XBRL de la SEC (EDGAR), gratuite et officielle.
 * Doc : https://www.sec.gov/search-filings/edgar-application-programming-interfaces
 * La SEC demande un User-Agent identifiant l'application et un contact : SEC_USER_AGENT dans l'environnement.
 */
type Fact = { start?: string; end: string; val: number; form?: string; fp?: string; filed?: string };
type Facts = Record<string, Record<string, { units?: Record<string, Fact[]> }>>;
export type SecData = { fin: AnnualFinancials[]; quarters: AnnualFinancials[]; shares: number | null; st: { annual: Statements; quarter: Statements } };

const UA = process.env.SEC_USER_AGENT || "MarketKap/1.0 (application d'analyse boursiere)";
const memo = new Map<number, { at: number; p: Promise<SecData | null> }>();
const DAY = 86400e3;

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;

/** Valeurs annuelles d'un concept, indexées par année de clôture (dernier dépôt retenu). */
function annual(facts: Facts, names: string[], unit = "USD", instant = false): Map<number, number> {
  const out = new Map<number, number>();
  for (const name of names) {
    const list = facts["us-gaap"]?.[name]?.units?.[unit];
    if (!list) continue;
    const best = new Map<number, Fact>();
    for (const f of list) {
      if (f.form !== "10-K" && f.form !== "10-K/A" && f.form !== "20-F" && f.form !== "40-F") continue;
      if (!instant && (!f.start || Math.abs(days(f.start, f.end) - 365) > 40)) continue;
      const y = Number(f.end.slice(0, 4)) - (Number(f.end.slice(5, 7)) <= 3 ? 1 : 0); // clôture en début d'année = exercice précédent
      const cur = best.get(y);
      if (!cur || f.end > cur.end || (f.end === cur.end && (f.filed ?? "") > (cur.filed ?? ""))) best.set(y, f);
    }
    // Un concept peut s'arrêter ou commencer en cours de route : on complète sans écraser.
    for (const [y, f] of best) if (!out.has(y)) out.set(y, f.val);
  }
  return out;
}

/**
 * Valeurs trimestrielles d'un concept, indexées par date de clôture (AAAA-MM).
 * Flux : périodes de ~3 mois des 10-Q ; le 4e trimestre = exercice annuel − 3 trimestres publiés.
 * Stocks (bilan) : valeur à chaque date de clôture.
 */
/** Trimestre calendaire (« 2023-1 ») d'une date de fin ; on recule de 15 jours car beaucoup d'exercices finissent le samedi le plus proche (ex. 1er avril = T1). */
function qkey(end: string) {
  const d = new Date(Date.parse(end) - 15 * 864e5);
  return `${d.getUTCFullYear()}-${Math.floor(d.getUTCMonth() / 3) + 1}`;
}

/** `additive` : false pour les grandeurs qui ne s'additionnent pas (nombre moyen d'actions, BPA) : pas de déduction par soustraction. */
function quarterly(facts: Facts, names: string[], unit = "USD", instant = false, additive = true): Map<string, number> {
  const out = new Map<string, number>();
  for (const name of names) {
    const list = facts["us-gaap"]?.[name]?.units?.[unit];
    if (!list) continue;
    const q = new Map<string, number>();
    const latest = new Map<string, Fact>(); // dernier dépôt par période (début → fin)
    for (const f of list) {
      if (!/^(10-Q|10-K)/.test(f.form ?? "")) continue;
      const k = `${instant ? "" : f.start}>${f.end}`;
      const c = latest.get(k);
      if (!c || (f.filed ?? "") > (c.filed ?? "")) latest.set(k, f);
    }
    if (instant) {
      for (const f of latest.values()) q.set(qkey(f.end), f.val);
    } else {
      // Les 10-Q publient souvent des cumuls depuis le début de l'exercice (3, 6, 9, 12 mois) :
      // un trimestre = cumul − cumul précédent de même début.
      const byStart = new Map<string, Fact[]>();
      for (const f of latest.values()) if (f.start) byStart.set(f.start, [...(byStart.get(f.start) ?? []), f]);
      const direct = new Map<string, number>(), derived = new Map<string, number>();
      for (const group of byStart.values()) {
        group.sort((a, b) => a.end.localeCompare(b.end));
        group.forEach((f, n) => {
          const d = days(f.start!, f.end), k = qkey(f.end);
          if (Math.abs(d - 91) <= 15) direct.set(k, f.val);
          else if (additive && n > 0 && [182, 273, 365].some((t) => Math.abs(d - t) <= 20)) {
            const p = group[n - 1];
            if (Math.abs(days(p.start!, p.end) - (d - 91)) <= 25) derived.set(k, f.val - p.val);
          }
        });
      }
      for (const [k, v] of derived) q.set(k, v);
      for (const [k, v] of direct) q.set(k, v);
    }
    for (const [k, v] of q) if (!out.has(k)) out.set(k, v);
  }
  return out;
}

async function load(cik: number): Promise<SecData | null> {
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, "0")}.json`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(9000) });
  if (!res.ok) return null;
  const j = (await res.json()) as { facts?: Facts };
  const f = j.facts;
  if (!f) return null;

  const rev = annual(f, ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet", "RevenuesNetOfInterestExpense"]);
  const gp = annual(f, ["GrossProfit"]);
  const cogs = annual(f, ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"]);
  const op = annual(f, ["OperatingIncomeLoss"]);
  const ni = annual(f, ["NetIncomeLoss", "ProfitLoss"]);
  const eps = annual(f, ["EarningsPerShareDiluted", "EarningsPerShareBasic"], "USD/shares");
  const sh = annual(f, ["WeightedAverageNumberOfDilutedSharesOutstanding", "WeightedAverageNumberOfSharesOutstandingBasic"], "shares");
  const ocf = annual(f, ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"]);
  const capex = annual(f, ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"]);
  const div = annual(f, ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"]);
  const bb = annual(f, ["PaymentsForRepurchaseOfCommonStock"]);
  const cash = annual(f, ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"], "USD", true);
  const debt = annual(f, ["LongTermDebt", "LongTermDebtNoncurrent", "DebtInstrumentCarryingAmount"], "USD", true);
  const debtCur = annual(f, ["LongTermDebtCurrent", "DebtCurrent"], "USD", true);
  const eq = annual(f, ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"], "USD", true);

  const last = new Date().getFullYear();
  // Tout l'historique XBRL publié (les dépôts structurés commencent en 2009).
  const years = [...rev.keys()].filter((y) => y >= 2007 && y <= last).sort((a, b) => a - b);
  const fin: AnnualFinancials[] = years.map((y) => {
    const revenue = rev.get(y) ?? 0, netIncome = ni.get(y) ?? 0, shares = sh.get(y) ?? 0;
    const o = ocf.get(y) ?? 0, c = -(capex.get(y) ?? 0);
    return {
      year: y, revenue, grossProfit: gp.get(y) ?? (cogs.has(y) ? revenue - cogs.get(y)! : 0), operatingIncome: op.get(y) ?? 0, netIncome,
      eps: eps.get(y) ?? (shares ? netIncome / shares : 0), sharesOut: shares, operatingCashFlow: o, capex: c, freeCashFlow: o + c,
      dividendsPaid: div.get(y) ?? 0, buybacks: bb.get(y) ?? 0, cash: cash.get(y) ?? 0,
      totalDebt: debt.get(y) ?? debtCur.get(y) ?? 0, totalEquity: eq.get(y) ?? 0,
    };
  }).filter((x) => x.revenue > 0);

  // Divisions d'actions : un saut quasi entier du nombre d'actions d'une année sur l'autre (4:1, 1:10…)
  // est reporté sur les années antérieures pour garder des séries par action comparables.
  let factor = 1;
  for (let i = fin.length - 1; i > 0; i--) {
    const cur = fin[i].sharesOut, prev = fin[i - 1].sharesOut;
    if (cur > 0 && prev > 0) {
      const r = cur / prev, k = r >= 1 ? Math.round(r) : 1 / Math.round(1 / r);
      if ((r > 1.8 || r < 0.55) && Math.abs(r / k - 1) < 0.12) factor *= k;
    }
    if (factor !== 1) { fin[i - 1].sharesOut *= factor; fin[i - 1].eps /= factor; }
  }

  // Trimestres : mêmes concepts, montants du trimestre seul.
  const qr = quarterly(f, ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet", "RevenuesNetOfInterestExpense"]), qgp = quarterly(f, ["GrossProfit"]), qcogs = quarterly(f, ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"]);
  const qop = quarterly(f, ["OperatingIncomeLoss"]), qni = quarterly(f, ["NetIncomeLoss", "ProfitLoss"]);
  const qeps = quarterly(f, ["EarningsPerShareDiluted", "EarningsPerShareBasic"], "USD/shares", false, false);
  const qsh = quarterly(f, ["WeightedAverageNumberOfDilutedSharesOutstanding", "WeightedAverageNumberOfSharesOutstandingBasic"], "shares", false, false);
  const qocf = quarterly(f, ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"]);
  const qcap = quarterly(f, ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"]);
  const qdiv = quarterly(f, ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"]), qbb = quarterly(f, ["PaymentsForRepurchaseOfCommonStock"]);
  const qcash = quarterly(f, ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"], "USD", true);
  const qdebt = quarterly(f, ["LongTermDebt", "LongTermDebtNoncurrent", "DebtInstrumentCarryingAmount"], "USD", true);
  const qeq = quarterly(f, ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"], "USD", true);
  const qord = (k: string) => { const [y, q] = k.split("-").map(Number); return y * 4 + q; };
  let lastSh = 0;
  const quarters: AnnualFinancials[] = [...qr.keys()].sort((a, b) => qord(a) - qord(b)).map((k) => {
    const revenue = qr.get(k) ?? 0, netIncome = qni.get(k) ?? 0, o = qocf.get(k) ?? 0, c = -(qcap.get(k) ?? 0);
    // Trimestre de clôture (publié dans le 10-K) : pas de moyenne trimestrielle, on garde la dernière connue.
    const shares = qsh.get(k) ?? lastSh; lastSh = shares;
    const [y, q] = k.split("-").map(Number);
    return {
      year: y, label: `T${q} ${y}`, revenue, grossProfit: qgp.get(k) ?? (qcogs.has(k) ? revenue - qcogs.get(k)! : 0), operatingIncome: qop.get(k) ?? 0,
      netIncome, eps: qeps.get(k) ?? (shares ? netIncome / shares : 0), sharesOut: shares, operatingCashFlow: o, capex: c, freeCashFlow: o + c,
      dividendsPaid: qdiv.get(k) ?? 0, buybacks: qbb.get(k) ?? 0, cash: qcash.get(k) ?? 0, totalDebt: qdebt.get(k) ?? 0, totalEquity: qeq.get(k) ?? 0,
    };
  }).filter((x) => x.revenue > 0).slice(-40);

  // Actions en circulation à la dernière date publiée (somme des catégories d'actions).
  const so = (j.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares ?? []) as Fact[];
  const lastEnd = so.reduce((m, x) => (x.end > m ? x.end : m), "");
  const byEnd = new Map<string, Fact>();
  for (const x of so.filter((x) => x.end === lastEnd)) {
    const k = `${x.val}`; // un même chiffre peut être déposé deux fois (10-K et 10-Q)
    if (!byEnd.has(k)) byEnd.set(k, x);
  }
  const shares = byEnd.size ? [...byEnd.values()].reduce((s, x) => s + x.val, 0) : fin.at(-1)?.sharesOut ?? null;
  // Date de clôture de l'exercice (ex. 30 juin pour Microsoft), d'après le dernier 10-K : sert à prendre le cours du bon jour.
  let fyEnd = "12-31";
  for (const name of ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "NetIncomeLoss"]) {
    const l = (f["us-gaap"]?.[name]?.units?.USD ?? []).filter((x) => /^(10-K|20-F|40-F)/.test(x.form ?? "") && x.start && Math.abs(days(x.start, x.end) - 365) <= 40);
    const last = l.reduce<Fact | null>((m, x) => (!m || x.end > m.end ? x : m), null);
    if (last) { fyEnd = last.end.slice(5); break; }
  }
  const endOf = (y: number) => `${Number(fyEnd.slice(0, 2)) <= 3 ? y + 1 : y}-${fyEnd}`;
  const st = secStatements(f, fin.map((x) => x.year), quarters.map((x) => x.label!), fin.map((x) => endOf(x.year)));
  // Dette : même définition que les états (court + long terme + dettes locatives).
  const td = (S: Statements, i: number) => [...S.balance].find((l) => l.key === "totalDebt")?.values[i] ?? null;
  fin.forEach((x, i) => { const v = td(st.annual, i); if (v != null) x.totalDebt = v; });
  quarters.forEach((x, i) => { const v = td(st.quarter, i); if (v != null) x.totalDebt = v; });
  return { fin, quarters, shares, st };
}

/** Concepts us-gaap par ligne canonique ; `neg` : paiement publié en positif, affiché en sortie de trésorerie. */
const TAGS: Record<string, { t: string[]; unit?: string; instant?: boolean; neg?: boolean; flip?: boolean; nonAdd?: boolean }> = {
  revenue: { t: ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet", "RevenuesNetOfInterestExpense"] },
  costOfRevenue: { t: ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"] },
  grossProfit: { t: ["GrossProfit"] },
  rnd: { t: ["ResearchAndDevelopmentExpense", "ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost"] },
  sga: { t: ["SellingGeneralAndAdministrativeExpense"] },
  sm: { t: ["SellingAndMarketingExpense", "SellingExpense", "MarketingAndAdvertisingExpense"] },
  ga: { t: ["GeneralAndAdministrativeExpense"] },
  opex: { t: ["OperatingExpenses", "CostsAndExpenses"] },
  operatingIncome: { t: ["OperatingIncomeLoss"] },
  interestIncome: { t: ["InvestmentIncomeInterest", "InterestIncomeOther"] },
  interestExpense: { t: ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"] },
  otherNonOp: { t: ["NonoperatingIncomeExpense", "OtherNonoperatingIncomeExpense"] },
  pretax: { t: ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"] },
  incomeTax: { t: ["IncomeTaxExpenseBenefit"] },
  netIncome: { t: ["NetIncomeLoss"] },
  profitLoss: { t: ["ProfitLoss"] },
  continuing: { t: ["IncomeLossFromContinuingOperations"] },
  minority: { t: ["NetIncomeLossAttributableToNoncontrollingInterest"], flip: true },
  da: { t: ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization", "DepreciationAmortizationAndAccretionNet", "Depreciation"] },
  epsBasic: { t: ["EarningsPerShareBasic"], unit: "USD/shares", nonAdd: true },
  epsDiluted: { t: ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted"], unit: "USD/shares", nonAdd: true },
  sharesBasic: { t: ["WeightedAverageNumberOfSharesOutstandingBasic"], unit: "shares", nonAdd: true },
  sharesDiluted: { t: ["WeightedAverageNumberOfDilutedSharesOutstanding"], unit: "shares", nonAdd: true },
  cash: { t: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"], instant: true },
  shortInvest: { t: ["ShortTermInvestments", "MarketableSecuritiesCurrent", "AvailableForSaleSecuritiesDebtSecuritiesCurrent"], instant: true },
  receivables: { t: ["AccountsReceivableNetCurrent", "ReceivablesNetCurrent"], instant: true },
  inventory: { t: ["InventoryNet"], instant: true },
  otherCurrentAssets: { t: ["OtherAssetsCurrent", "PrepaidExpenseAndOtherAssetsCurrent"], instant: true },
  currentAssets: { t: ["AssetsCurrent"], instant: true },
  ppe: { t: ["PropertyPlantAndEquipmentNet"], instant: true },
  goodwill: { t: ["Goodwill"], instant: true },
  intangibles: { t: ["IntangibleAssetsNetExcludingGoodwill", "FiniteLivedIntangibleAssetsNet"], instant: true },
  longInvest: { t: ["LongTermInvestments", "MarketableSecuritiesNoncurrent"], instant: true },
  nonCurrentAssets: { t: ["AssetsNoncurrent"], instant: true },
  totalAssets: { t: ["Assets"], instant: true },
  payables: { t: ["AccountsPayableCurrent"], instant: true },
  deferredRevenue: { t: ["ContractWithCustomerLiabilityCurrent", "DeferredRevenueCurrent"], instant: true },
  shortDebt: { t: ["LongTermDebtCurrent", "DebtCurrent", "ShortTermBorrowings"], instant: true },
  currentLiabilities: { t: ["LiabilitiesCurrent"], instant: true },
  longDebt: { t: ["LongTermDebtNoncurrent", "LongTermDebt"], instant: true },
  leaseOp: { t: ["OperatingLeaseLiability"], instant: true },
  leaseFin: { t: ["FinanceLeaseLiability"], instant: true },
  leaseCur: { t: ["OperatingLeaseLiabilityCurrent"], instant: true },
  leaseLong: { t: ["OperatingLeaseLiabilityNoncurrent"], instant: true },
  finLeaseCur: { t: ["FinanceLeaseLiabilityCurrent"], instant: true },
  finLeaseLong: { t: ["FinanceLeaseLiabilityNoncurrent"], instant: true },
  nonCurrentLiabilities: { t: ["LiabilitiesNoncurrent"], instant: true },
  totalLiabilities: { t: ["Liabilities"], instant: true },
  commonStock: { t: ["CommonStocksIncludingAdditionalPaidInCapital", "CommonStockValue"], instant: true },
  retained: { t: ["RetainedEarningsAccumulatedDeficit"], instant: true },
  equity: { t: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"], instant: true },
  sharesOut: { t: ["CommonStockSharesOutstanding"], unit: "shares", instant: true },
  cfNetIncome: { t: ["ProfitLoss", "NetIncomeLoss"] },
  cfDa: { t: ["DepreciationDepletionAndAmortization", "DepreciationAmortizationAndAccretionNet", "DepreciationAndAmortization"] },
  sbc: { t: ["ShareBasedCompensation", "AllocatedShareBasedCompensationExpense"] },
  ocf: { t: ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"] },
  capex: { t: ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"], neg: true },
  acquisitions: { t: ["PaymentsToAcquireBusinessesNetOfCashAcquired"], neg: true },
  investPurchases: { t: ["PaymentsToAcquireAvailableForSaleSecuritiesDebt", "PaymentsToAcquireInvestments", "PaymentsToAcquireMarketableSecurities"], neg: true },
  investSales: { t: ["ProceedsFromSaleMaturityAndCollectionsOfInvestments", "ProceedsFromMaturitiesPrepaymentsAndCallsOfAvailableForSaleSecurities", "ProceedsFromSaleAndMaturityOfMarketableSecurities"] },
  icf: { t: ["NetCashProvidedByUsedInInvestingActivities", "NetCashProvidedByUsedInInvestingActivitiesContinuingOperations"] },
  debtIssued: { t: ["ProceedsFromIssuanceOfLongTermDebt", "ProceedsFromIssuanceOfDebt"] },
  debtRepaid: { t: ["RepaymentsOfLongTermDebt", "RepaymentsOfDebt"], neg: true },
  stockIssued: { t: ["ProceedsFromIssuanceOfCommonStock", "ProceedsFromStockOptionsExercised"] },
  buybacks: { t: ["PaymentsForRepurchaseOfCommonStock"], neg: true },
  dividends: { t: ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"], neg: true },
  fcfFin: { t: ["NetCashProvidedByUsedInFinancingActivities", "NetCashProvidedByUsedInFinancingActivitiesContinuingOperations"] },
  netChange: { t: ["CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsPeriodIncreaseDecreaseIncludingExchangeRateEffect", "CashAndCashEquivalentsPeriodIncreaseDecrease"] },
};

/** États complets (annuels et trimestriels) à partir des mêmes faits XBRL. */
function secStatements(f: Facts, years: number[], qlabels: string[], ends: string[]): { annual: Statements; quarter: Statements } {
  const qk = qlabels.map((l) => { const [t, y] = l.split(" "); return `${y}-${t.slice(1)}`; });
  const A = new Map<string, (number | null)[]>(), Q = new Map<string, (number | null)[]>();
  for (const [k, d] of Object.entries(TAGS)) {
    const unit = d.unit ?? "USD", v = (n: number) => (d.neg ? -Math.abs(n) : d.flip ? -n : n);
    const a = annual(f, d.t, unit, d.instant);
    A.set(k, years.map((y) => (a.has(y) ? v(a.get(y)!) : null)));
    const q = quarterly(f, d.t, unit, d.instant, !d.nonAdd);
    Q.set(k, qk.map((x) => (q.has(x) ? v(q.get(x)!) : null)));
  }
  // Résultat net part du groupe : sans « NetIncomeLoss », résultat consolidé (ProfitLoss) moins la part des minoritaires.
  for (const M of [A, Q]) {
    const ni = M.get("netIncome")!, pl = M.get("profitLoss")!, mi = M.get("minority")!;
    // Certains déposants (émetteurs étrangers) publient « NetIncomeLoss » égal au résultat consolidé : on retire aussi les minoritaires.
    M.set("netIncome", ni.map((v, i) => (v != null && !(mi[i] && pl[i] != null && Math.abs(v - pl[i]!) < 1) ? v : pl[i] == null ? v : pl[i]! + (mi[i] ?? 0))));
  }
  return {
    annual: { ...buildStatements(years.map(String), (k) => A.get(k), {}, ends), currency: "USD" },
    quarter: { currency: "USD", ...buildStatements(qlabels, (k) => Q.get(k), {}, qk.map((x) => { const [y, q] = x.split("-").map(Number); return `${y}-${String(q * 3).padStart(2, "0")}-${q === 1 || q === 4 ? 31 : 30}`; })) },
  };
}

/** Données SEC mises en mémoire un jour par instance (le fichier source pèse plusieurs Mo). */
export function secData(cik: number): Promise<SecData | null> {
  const hit = memo.get(cik);
  if (hit && Date.now() - hit.at < DAY) return hit.p;
  const p = load(cik).catch(() => null);
  memo.set(cik, { at: Date.now(), p });
  p.then((v) => { if (!v) memo.delete(cik); });
  return p;
}

/** CIK SEC de toutes les sociétés cotées aux États-Unis, d'après la liste publique de la SEC (mise à jour quotidienne). */
let tickers: Promise<Map<string, number>> | null = null;
let tickersAt = 0;
function tickerMap(): Promise<Map<string, number>> {
  if (!tickers || Date.now() - tickersAt > DAY) {
    tickersAt = Date.now();
    tickers = fetch("https://www.sec.gov/files/company_tickers.json", { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(9000) })
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: Record<string, { cik_str: number; ticker: string }>) => new Map(Object.values(j).map((x) => [x.ticker.toUpperCase().replace(/\./g, "-"), x.cik_str])))
      .catch(() => { tickersAt = 0; return new Map<string, number>(); });
  }
  return tickers;
}
/** CIK d'un symbole américain (« ZETA.US », « BRK-B.US ») ; 0 si inconnu. */
export async function cikOf(symbol: string): Promise<number> {
  if (!symbol.endsWith(".US")) return 0;
  return (await tickerMap()).get(symbol.slice(0, -3).toUpperCase()) ?? 0;
}
