import { line } from "./statements";
import type { StatementLine, Statements } from "./types";

/**
 * Présentation des états financiers façon Stock Analysis : colonne « TTM » (12 derniers mois) en premier,
 * puis les périodes de la plus récente à la plus ancienne, avec lignes de croissance, marges et indicateurs complémentaires.
 * Tout est calculé à partir des comptes publiés ; rien n'est estimé.
 */
export type ViewKind = "money" | "ps" | "shares" | "pct";
export type ViewRow = { key: string; label: string; values: (number | null)[]; kind: ViewKind; strong?: boolean; sub?: boolean; tone?: boolean };
export type ViewCol = { label: string; end?: string };
export type StatementView = { cols: ViewCol[]; main: ViewRow[]; extra: ViewRow[] };

type S = (number | null)[];
const div = (a: number | null, b: number | null) => (a != null && b != null && b !== 0 && Number.isFinite(a / b) ? a / b : null);
/** Croissance : null si la base est nulle ou négative (Stock Analysis affiche « - » dans ce cas). */
const growth = (now: number | null, before: number | null) => (now != null && before != null && before > 0 ? now / before - 1 : null);

/**
 * `st` : périodes du plus ancien au plus récent. `ttm` : 12 derniers mois (colonne ajoutée en tête si plus récente que le dernier exercice).
 * `ttm.prev` : les 12 mois précédents, pour la croissance de la colonne TTM. `step` : écart entre une période et la même un an plus tôt (1 en annuel, 4 en trimestriel).
 */
export function buildView(view: "resultat" | "bilan" | "flux", st: Statements, o: { ttm?: Statements | null; step: number }): StatementView {
  const n = st.labels.length;
  const lastEnd = st.ends?.[n - 1] ?? "";
  const ttmEnd = o.ttm?.ends?.[0] ?? "";
  // TTM seulement s'il apporte une période plus récente, dans la même devise que les comptes annuels.
  const useTtm = !!o.ttm && ttmEnd > lastEnd && (!o.ttm.currency || !st.currency || o.ttm.currency === st.currency);
  const order = Array.from({ length: n }, (_, i) => n - 1 - i); // plus récent d'abord
  const cols: ViewCol[] = [
    ...(useTtm ? [{ label: view === "bilan" ? "Dernier" : "TTM", end: ttmEnd }] : []),
    ...order.map((i) => ({ label: st.labels[i], end: st.ends?.[i] })),
  ];
  /** Série d'une clé, dans l'ordre d'affichage (TTM puis du plus récent au plus ancien). */
  const ser = (key: string): S => [...(useTtm ? [line(o.ttm, key)[0] ?? null] : []), ...order.map((i) => line(st, key)[i] ?? null)];
  /** Même ligne un an plus tôt, colonne par colonne. */
  const prev = (key: string): S => {
    const all = line(st, key);
    return [
      ...(useTtm ? [line(o.ttm?.prev, key)[0] ?? (ttmEnd === lastEnd ? all[n - 2] ?? null : null)] : []),
      ...order.map((i) => (i - o.step >= 0 ? all[i - o.step] ?? null : null)),
    ];
  };
  const has = (v: S) => v.some((x) => x != null && x !== 0);
  const rows: ViewRow[] = [];
  const add = (r: ViewRow | null) => { if (r && has(r.values)) rows.push(r); };
  const src = (ls: StatementLine[], key: string) => ls.find((l) => l.key === key);
  const money = (key: string, label?: string, strong?: boolean, f: (v: number) => number = (v) => v): ViewRow | null => {
    const l = src([...st.income, ...st.balance, ...st.cashflow], key) ?? (useTtm ? src([...o.ttm!.income, ...o.ttm!.balance, ...o.ttm!.cashflow], key) : undefined);
    if (!l) return null;
    return { key, label: label ?? l.label, values: ser(key).map((v) => (v == null ? null : f(v))), kind: l.kind === "ps" ? "ps" : l.kind === "shares" ? "shares" : "money", strong: strong ?? l.strong };
  };
  const g = (key: string, label: string): ViewRow => {
    const now = ser(key), before = prev(key);
    return { key: key + "G", label, values: now.map((v, i) => growth(v, before[i])), kind: "pct", sub: true, tone: true };
  };
  const ratio = (key: string, label: string, a: S, b: S, sub = false): ViewRow => ({ key, label, values: a.map((x, i) => div(x, b[i])), kind: "pct", sub });

  if (view === "bilan") {
    for (const l of st.balance) add(money(l.key));
    return { cols, main: rows, extra: [] };
  }
  if (view === "flux") {
    for (const l of st.cashflow) {
      add(money(l.key));
      if (l.key === "ocf") add(g("ocf", "Croissance"));
      if (l.key === "fcf") {
        add(g("fcf", "Croissance du free cash flow"));
        add(ratio("fcfM", "Marge FCF", ser("fcf"), ser("revenue"), true));
        const sh = ser("sharesDiluted").map((v, i) => v ?? ser("sharesBasic")[i]);
        add({ key: "fcfPs", label: "Free cash flow par action", values: ser("fcf").map((v, i) => div(v, sh[i])), kind: "ps" });
      }
    }
    return { cols, main: rows, extra: [] };
  }

  // Compte de résultat, dans l'ordre de Stock Analysis.
  add(money("revenue", "Chiffre d'affaires", true));
  add(g("revenue", "Croissance du chiffre d'affaires"));
  add(money("costOfRevenue", "Coût des ventes"));
  add(money("grossProfit", "Marge brute", true));
  add(money("sga", "Frais commerciaux, généraux et administratifs"));
  add(money("rnd", "Recherche et développement"));
  add(money("opex", "Charges d'exploitation"));
  add(money("operatingIncome", "Résultat opérationnel", true));
  add(money("interestExpense", "Charges d'intérêts", false, (v) => -Math.abs(v)));
  add(money("interestIncome", "Produits d'intérêts et de placements"));
  add(money("otherNonOp", "Autres produits et charges non opérationnels"));
  const unusual = ser("unusual");
  if (has(unusual)) {
    add({ key: "ebtx", label: "Résultat avant impôt hors éléments exceptionnels", values: ser("pretax").map((v, i) => (v != null && unusual[i] != null ? v - unusual[i]! : null)), kind: "money" });
    add(money("unusual", "Éléments exceptionnels"));
  }
  add(money("pretax", "Résultat avant impôt"));
  add(money("incomeTax", "Impôt sur les bénéfices"));
  add(money("continuing", "Résultat des activités poursuivies"));
  add(money("minority", "Part des minoritaires"));
  add(money("netIncome", "Résultat net", true));
  add(g("netIncome", "Croissance du résultat net"));
  add(money("sharesBasic", "Actions en circulation (de base)"));
  add(money("sharesDiluted", "Actions en circulation (diluées)"));
  // Source sans nombre moyen d'actions : nombre d'actions en fin de période.
  const shKey = has(ser("sharesDiluted")) ? "sharesDiluted" : has(ser("sharesBasic")) ? "sharesBasic" : "sharesOut";
  if (shKey === "sharesOut") add(money("sharesOut", "Actions en circulation (fin de période)"));
  add({ ...g(shKey, "Variation du nombre d'actions"), tone: false });
  // BPA non publié pour une période (souvent la colonne TTM) : résultat net / nombre moyen d'actions.
  const ni = ser("netIncome");
  const fillEps = (r: ViewRow | null, shares: S) => r && { ...r, values: r.values.map((v, i) => v ?? div(ni[i], shares[i])) };
  add(fillEps(money("epsBasic", "BPA de base"), ser("sharesBasic").map((v, i) => v ?? ser("sharesOut")[i])));
  const epsD = fillEps(money("epsDiluted", "BPA dilué", true) ?? { key: "epsDiluted", label: "BPA dilué", values: ni.map(() => null), kind: "ps", strong: true }, ser("sharesDiluted").map((v, i) => v ?? ser("sharesBasic")[i] ?? ser("sharesOut")[i]))!;
  add(epsD);
  // Croissance du BPA sur la ligne affichée (BPA complétés compris) ; TTM comparé aux 12 mois précédents publiés.
  const t0 = useTtm ? 1 : 0, epsPrev = prev(has(ser("epsDiluted")) ? "epsDiluted" : "epsBasic");
  add({ key: "epsG", label: "Croissance du BPA", kind: "pct", sub: true, tone: true, values: epsD.values.map((v, j) => growth(v, j < t0 ? epsPrev[j] : epsD.values[j + o.step] ?? null)) });
  const main = rows.splice(0);

  // Indicateurs complémentaires.
  const rev = ser("revenue"), fcf = ser("fcf"), op = ser("operatingIncome"), pre = ser("pretax"), tax = ser("incomeTax");
  const sh = ser("sharesDiluted").map((v, i) => v ?? ser("sharesBasic")[i] ?? ser("sharesOut")[i]);
  add(money("fcf", "Free cash flow"));
  add({ key: "fcfPs", label: "Free cash flow par action", values: fcf.map((v, i) => div(v, sh[i])), kind: "ps" });
  add(ratio("gm", "Marge brute", ser("grossProfit"), rev));
  add(ratio("om", "Marge opérationnelle", op, rev));
  add(ratio("pm", "Marge nette", ser("netIncome"), rev));
  add(ratio("fm", "Marge free cash flow", fcf, rev));
  add(money("ebitda", "EBITDA"));
  add(ratio("em", "Marge EBITDA", ser("ebitda"), rev));
  add(money(has(ser("da")) ? "da" : "cfDa", "Amortissements (pour l'EBITDA)", false, (v) => Math.abs(v)));
  add(money("operatingIncome", "EBIT", false));
  add(ratio("ebm", "Marge EBIT", op, rev));
  add({ key: "etr", label: "Taux d'imposition effectif", values: tax.map((t, i) => (t != null && t >= 0 && pre[i] != null && pre[i]! > 0 ? t / pre[i]! : null)), kind: "pct" });
  return { cols, main, extra: rows };
}

/**
 * Séries des graphiques au-dessus des tableaux : du plus ancien au plus récent, puis TTM (ou « Dernier » pour le bilan),
 * avec la même règle que la colonne TTM du tableau. `keep` : nombre de périodes envoyées (compte gratuit).
 */
export function chartData(view: "resultat" | "bilan" | "flux", st: Statements, o: { ttm?: Statements | null; keep?: number }) {
  const n = st.labels.length, lastEnd = st.ends?.[n - 1] ?? "", ttmEnd = o.ttm?.ends?.[0] ?? "";
  const useTtm = !!o.ttm && ttmEnd > lastEnd && (!o.ttm.currency || !st.currency || o.ttm.currency === st.currency);
  const from = o.keep != null && n > o.keep ? n - o.keep : 0;
  const labels = [...st.labels.slice(from), ...(useTtm ? [view === "bilan" ? "Dernier" : "TTM"] : [])];
  const ser = (key: string): S => [...line(st, key).slice(from).map((v) => v ?? null), ...(useTtm ? [line(o.ttm, key)[0] ?? null] : [])];
  return { labels, ser };
}
