import "server-only";
import { cagr } from "./analysis";
import { unstable_cache } from "next/cache";
import { market } from "./market";
import { isRealSymbol } from "./discover";
import type { AnnualFinancials, Profile, Quote } from "./market/types";

/**
 * Méthode Scale Investor, pilier 1 (l'entonnoir) : des pure players de niches en forte croissance,
 * plutôt des mid-caps peu suivies. Le marché mère et la niche restent un jugement du conseiller ;
 * le filtre vérifie les critères chiffrés. Chaque critère rapporte des points ; le score est sur 100.
 */
export const STRATEGY = {
  name: "Méthode Scale Investor",
  criteria: [
    { key: "growth", label: "Chiffre d'affaires en croissance de plus de 15 % par an (3 ans), critère éliminatoire", points: 30 },
    { key: "margin", label: "Marge opérationnelle en amélioration sur 3 ans", points: 20 },
    { key: "fcf", label: "Free cash flow positif et qui suit la croissance", points: 20 },
    { key: "dilution", label: "Dilution faible (moins de 2 % d'actions en plus par an)", points: 15 },
    { key: "midcap", label: "Mid-cap : capitalisation entre 1 et 20 Md", points: 15 },
  ],
} as const;

export type Pick = {
  symbol: string; name: string; sector: string; price: number; changePct: number; currency: string; marketCap: number; logo?: string;
  score: number; passed: string[];
  metrics: { growth: number | null; margin: number | null; marginDelta: number | null; fcfGrowth: number | null; dilution: number | null; pfcf: number | null; fromHigh: number };
};

export function evaluate(q: Quote, p: Profile | null, f: AnnualFinancials[]): Pick | null {
  const l = f.at(-1), b = f.at(-4);
  if (!l || !l.revenue) return null;
  const growth = cagr(f.map((x) => x.revenue), 3);
  const margin = l.operatingIncome / l.revenue;
  const marginDelta = b && b.revenue ? margin - b.operatingIncome / b.revenue : null;
  const fcfGrowth = cagr(f.map((x) => x.freeCashFlow), 3);
  const dilution = cagr(f.map((x) => x.sharesOut), 3);
  const pfcf = l.freeCashFlow > 0 ? q.marketCap / l.freeCashFlow : null;
  const ok: Record<string, boolean> = {
    growth: (growth ?? 0) > 0.15,
    margin: (marginDelta ?? -1) > 0,
    fcf: l.freeCashFlow > 0 && fcfGrowth != null && fcfGrowth >= (growth ?? 0) * 0.5,
    dilution: dilution != null && dilution < 0.02,
    midcap: q.marketCap >= 1e9 && q.marketCap <= 20e9,
  };
  const passed = STRATEGY.criteria.filter((c) => ok[c.key]);
  return {
    symbol: q.symbol, name: p?.name ?? q.name, sector: p?.sector || "Autre", price: q.price, changePct: q.changePct, currency: q.currency, logo: p?.logo ?? market.logo(q.symbol),
    marketCap: q.marketCap, score: ok.growth ? passed.reduce((s, c) => s + c.points, 0) : Math.min(40, passed.reduce((s, c) => s + c.points, 0)), passed: passed.map((c) => c.label),
    metrics: { growth, margin, marginDelta, fcfGrowth, dilution, pfcf, fromHigh: q.yearHigh ? q.price / q.yearHigh - 1 : 0 },
  };
}

async function runScreen(): Promise<Pick[]> {
  const symbols = (await market.universe()).filter(isRealSymbol);
  const picks: (Pick | null)[] = [];
  // Par lots de 6 : les comptes SEC sont lourds et la SEC limite le nombre de requêtes par seconde.
  for (let i = 0; i < symbols.length; i += 6) {
    const batch = symbols.slice(i, i + 6);
    const quotes = await market.quotes(batch).catch(() => [] as Quote[]);
    picks.push(...await Promise.all(quotes.map(async (q) => {
      const [p, f] = await Promise.all([market.profile(q.symbol).catch(() => null), market.financials(q.symbol).catch(() => [])]);
      return evaluate(q, p, f);
    })));
  }
  return picks.filter((x): x is Pick => x !== null && Number.isFinite(x.price)).sort((a, b) => b.score - a.score || (b.metrics.growth ?? 0) - (a.metrics.growth ?? 0));
}

/** Classe l'univers (vraies sociétés uniquement) selon la stratégie. Le résultat, léger, est gardé 6 h. */
export const screen = unstable_cache(runScreen, ["screen-v2"], { revalidate: 6 * 3600 });
