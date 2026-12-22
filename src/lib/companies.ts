import "server-only";
import { THEMES } from "./discover";
import { usdPrices } from "./market/rates";
import { lightQuotes, listCompanies, perfQuotes, type Company } from "./market/catalog";

/** Filtres de la page « Toutes les entreprises », tels qu'ils figurent dans l'adresse. */
export type CompanyQuery = { theme?: string; secteur?: string; pays?: string; taille?: string; tri?: string; q?: string; vue?: string };
export type CompanyRow = Company & { price?: number; changePct?: number; w1?: number; m1?: number; ytd?: number; y1?: number };
export const PAGE = 30;
/** Hausses et baisses : les cours se chargent un par un, on classe donc les plus grandes de la sélection. */
export const RANKED = 80;

export function selectCompanies(f: CompanyQuery): Company[] {
  const t = THEMES.find((x) => x.key === f.theme);
  const region = f.pays?.startsWith("r-") ? f.pays.slice(2) : undefined;
  return listCompanies({
    symbols: t && [...t.symbols, ...(t.more ?? [])], match: t?.match, sector: f.secteur || undefined, region, country: region ? undefined : f.pays || undefined,
    size: Number(f.taille) || undefined, q: f.q?.slice(0, 60),
  });
}

const withLight = async (list: Company[]): Promise<CompanyRow[]> => {
  const m = new Map((await lightQuotes(list.map((c) => c.symbol)).then(usdPrices).catch(() => [])).map((q) => [q.symbol, q]));
  return list.map((c) => ({ ...c, price: m.get(c.symbol)?.price, currency: m.get(c.symbol)?.currency ?? c.currency, changePct: m.get(c.symbol)?.changePct }));
};

/** Une page de résultats avec les cours. NaN devient null en JSON : l'affichage traite les deux comme « — ». */
export async function companyPage(f: CompanyQuery, page: number, all = selectCompanies(f)): Promise<CompanyRow[]> {
  const slice = <T,>(l: T[]) => l.slice(page * PAGE, (page + 1) * PAGE);
  const perf = f.vue === "perf";
  let rows: CompanyRow[];
  if (f.tri === "hausses" || f.tri === "baisses") {
    const s = f.tri === "hausses" ? -1 : 1;
    rows = slice((await withLight(all.slice(0, RANKED))).filter((r) => r.changePct != null).sort((a, b) => s * (a.changePct! - b.changePct!)));
  } else {
    const list = slice(f.tri === "nom" ? [...all].sort((a, b) => a.name.localeCompare(b.name, "fr")) : all);
    if (!perf) return withLight(list);
    rows = list;
  }
  if (!perf) return rows;
  const m = new Map((await perfQuotes(rows.map((r) => r.symbol)).then(usdPrices).catch(() => [])).map((q) => [q.symbol, q]));
  return rows.map((r) => { const q = m.get(r.symbol); return q ? { ...r, price: q.price, currency: q.currency, changePct: q.changePct, w1: q.w1, m1: q.m1, ytd: q.ytd, y1: q.y1 } : r; });
}
