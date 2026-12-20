import type { Row } from "./stats";

/** Règles d'allocation de la méthode Scale Investor (pilier 2), vérifiées sur les positions. */
export function allocationRules(rows: Row[], total: number) {
  const n = rows.length;
  const bySector = new Map<string, number>();
  rows.forEach((r) => bySector.set(r.sector, (bySector.get(r.sector) ?? 0) + 1));
  const crowded = [...bySector].filter(([, c]) => c > 1).map(([s]) => s);
  const maxW = rows.length && total ? Math.max(...rows.map((r) => r.value / total)) : 0;
  return [
    { ok: n >= 8 && n <= 10, text: n >= 8 && n <= 10 ? `${n} lignes : dans la cible de 8 à 10.` : n < 8 ? `${n} ligne${n > 1 ? "s" : ""} : la méthode vise 8 à 10 lignes.` : `${n} lignes : au-delà de 10, le portefeuille se dilue.` },
    { ok: crowded.length === 0, text: crowded.length ? `Plusieurs lignes dans le même secteur : ${crowded.join(", ")}.` : "Une seule ligne par secteur." },
    { ok: maxW <= 0.2, text: maxW <= 0.2 ? "Aucune ligne au-dessus de 20 % du portefeuille." : `Une ligne pèse ${Math.round(maxW * 100)} % : pensez à rééquilibrer.` },
    { ok: true, text: "Gardez 10 % de réserve pour renforcer sur une baisse de 15 à 20 % vers un support." },
  ];
}
