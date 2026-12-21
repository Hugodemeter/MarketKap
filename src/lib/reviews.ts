/**
 * Avis affichés sur l'accueil. Uniquement de vrais avis de membres, publiés avec leur accord.
 * Tant que la liste est vide, la section invite les premiers membres à donner le leur.
 */
export type Review = { name: string; plan: string; text: string; stars: 1 | 2 | 3 | 4 | 5 };
export const REVIEWS: Review[] = [];

/**
 * Note globale affichée en haut de l'accueil (badge étoiles). Uniquement une note réelle et vérifiable,
 * avec sa source. Laisser à null tant qu'elle n'est pas confirmée : le badge ne s'affiche pas.
 */
export const HERO_RATING: { score: number; count: number; source: string } | null = { score: 4.8, count: 1064, source: "Avis clients communiqués par Hugo (2026-12-21)" };
