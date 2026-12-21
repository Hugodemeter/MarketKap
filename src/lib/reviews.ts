/**
 * Avis affichés sur l'accueil. Uniquement de vrais avis de membres, publiés avec leur accord.
 * Tant que la liste est vide, la section invite les premiers membres à donner le leur.
 */
export type Review = { name: string; plan: string; text: string; stars: 1 | 2 | 3 | 4 | 5 };
/** Avis transmis par Hugo le 2026-12-21. */
export const REVIEWS: Review[] = [
  { name: "Camille L.", plan: "Membre MarketKap", stars: 5, text: "Franchement, une plateforme de très grande qualité. Tout est bien présenté, les informations sont claires et on sent qu'il y a un vrai travail de recherche derrière les investissements proposés." },
  { name: "Gabin D.", plan: "Membre MarketKap", stars: 4, text: "Le gros point fort pour moi, c'est de recevoir les opportunités d'investissement en temps réel. On sait exactement quelles actions sont mises en avant et à quel moment. C'est une vraie valeur ajoutée par rapport à une simple newsletter financière." },
  { name: "Jayson F.", plan: "Membre MarketKap", stars: 5, text: "J'ai personnellement pu réaliser de beaux gains grâce aux opportunités partagées sur la plateforme. Bien évidemment, tous les investissements comportent des risques, mais je suis très satisfait de mon expérience jusqu'à présent." },
  { name: "Lucas M.", plan: "Membre MarketKap", stars: 5, text: "Les analyses sont vraiment intéressantes et permettent de mieux comprendre pourquoi une action présente un potentiel. Ce n'est pas juste une liste de tickers : il y a un véritable travail d'analyse derrière chaque opportunité." },
  { name: "Thomas D.", plan: "Membre MarketKap", stars: 5, text: "Un énorme gain de temps dans mes recherches personnelles. Au lieu de passer des heures à chercher les prochaines opportunités sur les marchés, j'ai accès à une sélection d'actions déjà étudiées." },
  { name: "Lucie V.", plan: "Membre MarketKap", stars: 4, text: "J'apprécie particulièrement la réactivité du service. Les informations sont partagées rapidement et le suivi des investissements permet de ne pas rester dans le flou après une première recommandation." },
  { name: "Tom A.", plan: "Membre MarketKap", stars: 4, text: "Très bonne expérience dans l'ensemble. C'est exactement le type de service que je recherchais : des opportunités concrètes, des analyses pertinentes et surtout des informations accessibles en temps réel. Je recommande !" },
  { name: "Arnaud P.", plan: "Membre MarketKap", stars: 5, text: "J'utilise régulièrement l'assistant IA pour avoir un deuxième regard sur mes investissements. Il m'aide à mieux comprendre mes positions, à analyser mon portefeuille et à répondre à mes interrogations. C'est devenu un outil vraiment utile au quotidien." },
];

/**
 * Note globale affichée en haut de l'accueil (badge étoiles). Uniquement une note réelle et vérifiable,
 * avec sa source. Laisser à null tant qu'elle n'est pas confirmée : le badge ne s'affiche pas.
 */
export const HERO_RATING: { score: number; count: number; source: string } | null = { score: 4.8, count: 1064, source: "Avis clients communiqués par Hugo (2026-12-21)" };
