/** Formules d'abonnement affichées sur l'accueil (prix en euros TTC). Stripe se branchera sur les mêmes identifiants. */
export type Offer = { id: "essentiel" | "investisseur" | "cercle"; name: string; desc: string; monthly: number; yearly: number; popular?: boolean; includes?: string; perks: string[]; missing?: string[] };

export const OFFERS: Offer[] = [
  {
    id: "essentiel", name: "Essentiel", desc: "Pour suivre ton portefeuille et apprendre la méthode.", monthly: 19, yearly: 190,
    perks: ["Portefeuille et P&L en temps réel", "Fiches de 6 000 entreprises", "Calls publiés, avec 30 jours de décalage", "Règles et formation à la méthode"],
    missing: ["Calls en temps réel", "Pépites du moment", "Assistant IA"],
  },
  {
    id: "investisseur", name: "Investisseur", desc: "Pour investir avec la méthode, au moment où ça compte.", monthly: 39, yearly: 390, popular: true, includes: "Tout Essentiel, plus :",
    perks: ["Calls en temps réel, avec thèse et objectif", "Alertes quand un objectif est proche", "Pépites du moment, chaque semaine", "Assistant IA, 50 questions par mois", "Comptes annuels et trimestriels complets"],
  },
  {
    id: "cercle", name: "Cercle", desc: "Pour aller plus loin, en petit groupe.", monthly: 99, yearly: 990, includes: "Tout Investisseur, plus :",
    perks: ["Live mensuel avec Hugo, questions-réponses", "Assistant IA, 200 questions par mois", "Communauté privée", "Accès anticipé aux nouveaux calls", "Places limitées"],
  },
];
