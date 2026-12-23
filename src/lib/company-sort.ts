/** Tris du tableau des entreprises. Dans l'adresse : `tri=mois` (sens habituel de la colonne) ou `tri=-mois` (sens inverse). */
export type SortCol = "nom" | "secteur" | "activite" | "pays" | "cours" | "jour" | "semaine" | "mois" | "janvier" | "an";
export type Sort = { col: SortCol; reverse: boolean };

const TEXT = ["nom", "secteur", "activite", "pays"];
const PERF = ["nom", "cours", "jour", "semaine", "mois", "janvier", "an"];
const APERCU = [...TEXT, "cours", "jour"];
const OLD: Record<string, string> = { hausses: "jour", baisses: "-jour" };

/** Colonne de texte : de A à Z d'abord, sur toute la liste. Sinon : du plus haut au plus bas, d'après les cours. */
export const isText = (c: SortCol) => TEXT.includes(c);

export function parseSort(tri: string | undefined, perf: boolean): Sort | null {
  const v = OLD[tri ?? ""] ?? tri ?? "";
  const reverse = v.startsWith("-"), col = reverse ? v.slice(1) : v;
  return (perf ? PERF : APERCU).includes(col) ? { col: col as SortCol, reverse } : null;
}
export const sortValue = (s: Sort | null) => (s ? `${s.reverse ? "-" : ""}${s.col}` : "");
