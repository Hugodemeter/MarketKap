/**
 * Avis affichés sur l'accueil. Uniquement de vrais avis de membres, publiés avec leur accord.
 * Tant que la liste est vide, la section invite les premiers membres à donner le leur.
 */
export type Review = { name: string; plan: string; text: string; stars: 1 | 2 | 3 | 4 | 5 };
export const REVIEWS: Review[] = [];
