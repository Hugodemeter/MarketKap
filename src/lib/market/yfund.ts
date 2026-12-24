import "server-only";
import { buildStatements, line } from "./statements";
import { qLabel } from "./yahoo";
import type { AnnualFinancials, Statements } from "./types";

/**
 * Comptes annuels et trimestriels de toutes les entreprises cotées couvertes par Yahoo Finance (Europe, Asie, Amérique),
 * par l'API publique « fundamentals-timeseries », sans clé : elle répond depuis Vercel, contrairement à quoteSummary.
 * Sert pour tout ce que les comptes SEC ne couvrent pas, en attendant EODHD (source sous licence pour les clients payants).
 */

type Section = "income" | "balance" | "cashflow";
/** Ligne canonique → types Yahoo (sans préfixe annual / quarterly), par ordre de préférence. */
const TYPES: Record<Section, Record<string, string[]>> = {
  income: {
    revenue: ["TotalRevenue", "OperatingRevenue"], costOfRevenue: ["CostOfRevenue", "ReconciledCostOfRevenue"], grossProfit: ["GrossProfit"],
    rnd: ["ResearchAndDevelopment"], sga: ["SellingGeneralAndAdministration"], opex: ["OperatingExpense"],
    operatingIncome: ["OperatingIncome", "TotalOperatingIncomeAsReported", "EBIT"], interestIncome: ["InterestIncome", "InterestIncomeNonOperating"],
    interestExpense: ["InterestExpense", "InterestExpenseNonOperating"], otherNonOp: ["OtherNonOperatingIncomeExpenses", "OtherIncomeExpense"],
    unusual: ["TotalUnusualItems"], pretax: ["PretaxIncome"], incomeTax: ["TaxProvision"],
    continuing: ["NetIncomeContinuousOperations"], minority: ["MinorityInterests"], netIncome: ["NetIncomeCommonStockholders", "NetIncome", "NetIncomeContinuousOperations"],
    da: ["ReconciledDepreciation"], ebitda: ["EBITDA", "NormalizedEBITDA"], epsBasic: ["BasicEPS"], epsDiluted: ["DilutedEPS"],
    sharesBasic: ["BasicAverageShares"], sharesDiluted: ["DilutedAverageShares"],
  },
  balance: {
    cash: ["CashAndCashEquivalents", "CashCashEquivalentsAndShortTermInvestments"], shortInvest: ["OtherShortTermInvestments"],
    receivables: ["AccountsReceivable", "Receivables"], inventory: ["Inventory"], otherCurrentAssets: ["OtherCurrentAssets"], currentAssets: ["CurrentAssets"],
    ppe: ["NetPPE"], goodwill: ["Goodwill"], intangibles: ["OtherIntangibleAssets"], longInvest: ["InvestmentsAndAdvances", "LongTermEquityInvestment"],
    nonCurrentAssets: ["TotalNonCurrentAssets"], totalAssets: ["TotalAssets"], payables: ["AccountsPayable", "Payables"],
    deferredRevenue: ["CurrentDeferredRevenue", "CurrentDeferredLiabilities"], shortDebt: ["CurrentDebt", "CurrentDebtAndCapitalLeaseObligation"],
    currentLiabilities: ["CurrentLiabilities"], longDebt: ["LongTermDebt", "LongTermDebtAndCapitalLeaseObligation"],
    nonCurrentLiabilities: ["TotalNonCurrentLiabilitiesNetMinorityInterest"], totalLiabilities: ["TotalLiabilitiesNetMinorityInterest"],
    commonStock: ["CommonStock", "CapitalStock"], retained: ["RetainedEarnings"], equity: ["StockholdersEquity", "CommonStockEquity"],
    sharesOut: ["OrdinarySharesNumber", "ShareIssued"], totalDebt: ["TotalDebt"],
  },
  cashflow: {
    cfDa: ["DepreciationAndAmortization", "DepreciationAmortizationDepletion"],
    sbc: ["StockBasedCompensation"], workingCapital: ["ChangeInWorkingCapital"], ocf: ["OperatingCashFlow", "CashFlowFromContinuingOperatingActivities"],
    capex: ["CapitalExpenditure"], acquisitions: ["PurchaseOfBusiness", "NetBusinessPurchaseAndSale"], investPurchases: ["PurchaseOfInvestment"],
    investSales: ["SaleOfInvestment"], icf: ["InvestingCashFlow"], debtIssued: ["IssuanceOfDebt", "LongTermDebtIssuance"],
    debtRepaid: ["RepaymentOfDebt", "LongTermDebtPayments"], stockIssued: ["IssuanceOfCapitalStock", "CommonStockIssuance"],
    buybacks: ["RepurchaseOfCapitalStock", "CommonStockPayments"], dividends: ["CashDividendsPaid", "CommonStockDividendPaid"],
    fcfFin: ["FinancingCashFlow"], netChange: ["ChangesInCash"], fcf: ["FreeCashFlow"],
  },
};
const ALL = [...new Set(Object.values(TYPES).flatMap((s) => Object.values(s).flat()))];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

type Point = { asOfDate: string; periodType?: string; currencyCode?: string; reportedValue?: { raw?: number } };
type Raw = Map<string, Map<string, number>>; // type → date de clôture → valeur

async function fetchSeries(ysym: string, prefix: "annual" | "quarterly" | "trailing", types: string[]): Promise<{ data: Raw; currency: string | null }> {
  const data: Raw = new Map();
  let currency: string | null = null;
  // Requêtes découpées pour garder des URL raisonnables.
  const chunks: string[][] = [];
  for (let i = 0; i < types.length; i += 45) chunks.push(types.slice(i, i + 45));
  await Promise.all(chunks.map(async (chunk) => {
    const url = `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(ysym)}?symbol=${encodeURIComponent(ysym)}&type=${chunk.map((t) => prefix + t).join(",")}&period1=1262304000&period2=${Math.floor(Date.now() / 864e5) * 86400}`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, next: { revalidate: 43200 }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return;
      const j = await res.json();
      for (const r of (j?.timeseries?.result ?? []) as Record<string, unknown>[]) {
        const t = ((r.meta as { type?: string[] })?.type ?? [])[0];
        const pts = t ? (r[t] as (Point | null)[] | undefined) : undefined;
        if (!t || !pts?.length) continue;
        const m = new Map<string, number>();
        for (const p of pts) {
          const v = p?.reportedValue?.raw;
          if (p?.asOfDate && typeof v === "number" && Number.isFinite(v)) { m.set(p.asOfDate, v); currency ??= p.currencyCode ?? null; }
        }
        if (m.size) data.set(t.slice(prefix.length), m);
      }
    } catch { /* source indisponible : on rend ce qu'on a */ }
  }));
  return { data, currency };
}

export type YFund = { st: Statements; fin: AnnualFinancials[]; currency: string | null };

const FLOW = [...new Set([...Object.values(TYPES.income), ...Object.values(TYPES.cashflow)].flat())];
const STOCK = [...new Set(Object.values(TYPES.balance).flat())];

async function load(ysym: string, period: "annual" | "quarter" | "ttm"): Promise<YFund | null> {
  const prefix = period === "quarter" ? "quarterly" : period === "ttm" ? "trailing" : "annual";
  let { data, currency } = await fetchSeries(ysym, prefix, period === "ttm" ? FLOW : ALL);
  if (period === "ttm" && data.size) {
    // 12 mois glissants : flux « trailing » de Yahoo (gère aussi les comptes semestriels) + dernier bilan publié.
    const q = await fetchSeries(ysym, "quarterly", STOCK);
    const a = await fetchSeries(ysym, "annual", STOCK);
    const last = (m: Map<string, number>) => { const k = [...m.keys()].sort().at(-1)!; return [k, m.get(k)!] as const; };
    const anchorMap = [...TYPES.income.revenue, ...TYPES.income.netIncome].map((t) => data.get(t)).find((m) => m?.size);
    const anchorDate = anchorMap ? [...anchorMap.keys()].sort().at(-1)! : [...data.values()][0].keys().next().value!;
    for (const t of STOCK) {
      const cand = [q.data.get(t), a.data.get(t)].filter((m): m is Map<string, number> => !!m?.size).map(last).sort((x, y) => y[0].localeCompare(x[0]))[0];
      if (cand) data.set(t, new Map([[anchorDate, cand[1]]]));
    }
    currency ??= q.currency ?? a.currency;
  }
  if (!data.size) return null;
  const pickType = (key: string) => {
    for (const s of Object.keys(TYPES) as Section[]) for (const t of TYPES[s][key] ?? []) if (data.get(t)?.size) return data.get(t)!;
    return undefined;
  };
  const revenue = pickType("revenue"), netIncome = pickType("netIncome");
  const anchor = revenue ?? netIncome;
  if (!anchor) return null;
  // Périodes : dates de clôture du compte de résultat, de la plus ancienne à la plus récente.
  const dates = [...anchor.keys()].sort().slice(period === "quarter" ? -12 : period === "ttm" ? -1 : -10);
  const labels = dates.map((d) => (period === "quarter" ? qLabel(d) : period === "ttm" ? "12 m" : d.slice(0, 4)));
  // Bilan : clôture la plus proche (à 10 jours près) si les dates diffèrent un peu.
  const at = (m: Map<string, number> | undefined, d: string) => {
    if (!m) return null;
    if (m.has(d)) return m.get(d)!;
    const t = Date.parse(d);
    for (const [k, v] of m) if (Math.abs(Date.parse(k) - t) < 10 * 864e5) return v;
    return null;
  };
  const rawAt = (ds: string[]) => (key: string) => { const m = pickType(key); return m ? ds.map((d) => at(m, d)) : undefined; };
  const getAt = (ds: string[]) => (key: string) => {
    const raw = rawAt(ds);
    const s = raw(key);
    if (!s) return s;
    // Données Yahoo aberrantes pour certains comptes IFRS : « résultats non distribués » = résultat de l'exercice, « autres actifs courants » à −1.
    if (key === "retained") { const ni = raw("netIncome"); if (ni && s.every((v, i) => v == null || v === ni[i])) return undefined; }
    if (key === "otherCurrentAssets") return s.map((v) => (v != null && Math.abs(v) <= 1e6 ? null : v));
    return s;
  };
  const get = getAt(dates);
  const st: Statements = { ...buildStatements(labels, get, {}, dates), currency };
  if (period === "ttm") {
    // 12 mois glissants un an plus tôt (pour la croissance de la colonne TTM), si Yahoo publie cette date.
    const t0 = Date.parse(dates[0]);
    const pd = [...anchor.keys()].sort().reverse().find((d) => { const j = (t0 - Date.parse(d)) / 864e5; return j > 330 && j < 400; });
    if (pd) st.prev = { ...buildStatements(["12 m"], getAt([pd]), {}, [pd]), currency };
  }
  const v = (key: string, i: number) => { const s = key === "totalDebt" ? get("totalDebt") ?? [] : line(st, key); return s[i] ?? 0; };
  const fin: AnnualFinancials[] = dates.map((d, i) => {
    const rev = v("revenue", i), ni = v("netIncome", i), ocf = v("ocf", i), capex = -Math.abs(v("capex", i));
    const shares = v("sharesDiluted", i) || v("sharesOut", i) || v("sharesBasic", i);
    return {
      year: Number(d.slice(0, 4)), label: period === "quarter" ? labels[i] : undefined, end: d,
      revenue: rev, grossProfit: v("grossProfit", i), operatingIncome: v("operatingIncome", i), netIncome: ni,
      eps: v("epsDiluted", i) || v("epsBasic", i) || (shares ? ni / shares : 0), sharesOut: shares,
      operatingCashFlow: ocf, capex, freeCashFlow: v("fcf", i) || ocf + capex,
      dividendsPaid: Math.abs(v("dividends", i)), buybacks: Math.abs(v("buybacks", i)),
      cash: v("cash", i), totalDebt: v("totalDebt", i) || v("shortDebt", i) + v("longDebt", i), totalEquity: v("equity", i),
    };
  }).filter((x) => x.revenue > 0 || x.netIncome !== 0);
  return { st, fin, currency };
}

const memo = new Map<string, Promise<YFund | null>>();
/** Comptes Yahoo d'un titre (symbole au format Yahoo : MC.PA, SAP.DE, 7203.T…), mis en cache 12 h. */
export function yahooFundamentals(ysym: string, period: "annual" | "quarter" | "ttm" = "annual"): Promise<YFund | null> {
  const k = `${ysym}|${period}`;
  if (!memo.has(k)) {
    const p = load(ysym, period).catch(() => null);
    memo.set(k, p);
    p.then((r) => { if (!r) memo.delete(k); });
    if (memo.size > 400) memo.delete(memo.keys().next().value!);
  }
  return memo.get(k)!;
}

/** Dernier nombre d'actions publié, pour la capitalisation (requête légère). */
export async function yahooShares(ysym: string): Promise<number | null> {
  const { data } = await fetchSeries(ysym, "quarterly", ["OrdinarySharesNumber", "ShareIssued"]);
  let { data: a } = { data: data };
  if (!a.size) a = (await fetchSeries(ysym, "annual", ["OrdinarySharesNumber", "ShareIssued"])).data;
  for (const t of ["OrdinarySharesNumber", "ShareIssued"]) {
    const m = a.get(t);
    if (m?.size) return m.get([...m.keys()].sort().at(-1)!) ?? null;
  }
  return null;
}
