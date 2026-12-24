import "server-only";
import { THEMES } from "./discover";
import { isText, parseSort, type Sort, type SortCol } from "./company-sort";
import { usdPrices } from "./market/rates";
import { COMPANY_CURRENCY } from "./market/usd";
import { bulkPerf, lightQuotes, listCompanies, perfQuotes, type Company } from "./market/catalog";

/** Filtres de la page « Toutes les entreprises », tels qu'ils figurent dans l'adresse. */
export type CompanyQuery = { theme?: string; secteur?: string; pays?: string; taille?: string; tri?: string; q?: string; vue?: string };
export type CompanyRow = Company & { price?: number; changePct?: number; w1?: number; m1?: number; ytd?: number; y1?: number };
export const PAGE = 30;
/** Tri d'après les cours : ils viennent de Yahoo à la demande, on classe donc les plus grandes de la sélection. */
export const RANKED = 1000;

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

const TEXTS: Partial<Record<SortCol, (c: Company) => string>> = { nom: (c) => c.name, secteur: (c) => c.sector, activite: (c) => c.activity, pays: (c) => c.country };
const FIGURES: Partial<Record<SortCol, (r: CompanyRow) => number | undefined>> = { jour: (r) => r.changePct, semaine: (r) => r.w1, mois: (r) => r.m1, janvier: (r) => r.ytd, an: (r) => r.y1 };
const abc = new Intl.Collator("fr", { numeric: true });

/** Tri stable : à égalité, la plus grande entreprise reste devant ; les cases vides ferment la liste. */
function byText(list: Company[], { col, reverse }: Sort) {
  const v = TEXTS[col]!, s = reverse ? -1 : 1;
  return [...list].sort((a, b) => Number(!v(a)) - Number(!v(b)) || s * abc.compare(v(a), v(b)));
}

/** Classement d'après les cours. Les actions sans donnée ferment toujours la liste. */
async function byFigure(list: Company[], { col, reverse }: Sort): Promise<CompanyRow[]> {
  const m = new Map((await bulkPerf(list.map((c) => c.symbol)).then(usdPrices)).map((q) => [q.symbol, q]));
  const rows = list.map((c): CompanyRow => { const q = m.get(c.symbol); return q ? { ...c, price: q.price, currency: q.currency, changePct: q.changePct, w1: q.w1, m1: q.m1, ytd: q.ytd, y1: q.y1 } : c; });
  // Un cours resté dans sa devise d'origine (taux introuvable) ne se compare pas aux autres : il ferme la liste.
  const v = (r: CompanyRow) => { const x = col === "cours" ? (r.currency === COMPANY_CURRENCY ? r.price : undefined) : FIGURES[col]!(r); return x != null && Number.isFinite(x) ? x : null; };
  const s = reverse ? 1 : -1;
  return rows.map((r) => ({ r, x: v(r) })).sort((a, b) => (a.x == null || b.x == null ? Number(a.x == null) - Number(b.x == null) : s * (a.x - b.x))).map(({ r }) => r);
}

/** Une page de résultats avec les cours. NaN devient null en JSON : l'affichage traite les deux comme « — ». */
export async function companyPage(f: CompanyQuery, page: number, all = selectCompanies(f)): Promise<CompanyRow[]> {
  const slice = <T,>(l: T[]) => l.slice(page * PAGE, (page + 1) * PAGE);
  const perf = f.vue === "perf", sort = parseSort(f.tri, perf);
  if (sort && !isText(sort.col)) return slice(await byFigure(all.slice(0, RANKED), sort));
  const rows = slice(sort ? byText(all, sort) : all);
  if (!perf) return withLight(rows);
  const m = new Map((await perfQuotes(rows.map((r) => r.symbol)).then(usdPrices).catch(() => [])).map((q) => [q.symbol, q]));
  return rows.map((r) => { const q = m.get(r.symbol); return q ? { ...r, price: q.price, currency: q.currency, changePct: q.changePct, w1: q.w1, m1: q.m1, ytd: q.ytd, y1: q.y1 } : r; });
}
