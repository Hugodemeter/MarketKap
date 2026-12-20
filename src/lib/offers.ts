/** Offres (Hugo, 17/12 15:53 ; prix alignés sur Whop le 20/12) : Gratuit, Premium (best seller) et VIP. Prix en euros TTC, textes repris mot pour mot. */
export type Offer = { id: "premium" | "vip"; name: string; tag: string; desc: string; monthly: number; yearly: number; daily?: number; perks: string[] };

export const FREE = {
  name: "Gratuit", tag: "Free", desc: "Pour découvrir la plateforme et suivre ses investissements.",
  perks: [
    "Portefeuille et P&L en temps réel",
    "Fiches et analyses de 20 000 actifs",
    "Anciens Stock Picks",
    "Suivi des entreprises favorites (Watchlist)",
    "Données financières et indicateurs fondamentaux",
    "Accès aux analyses publiques",
  ],
};

export const PREMIUM: Offer & { daily: number } = {
  id: "premium", name: "Premium", tag: "Best seller", monthly: 47, yearly: 399, daily: 1.57,
  desc: "Accès aux opportunités, analyses, screener, intelligence de portefeuille et communauté.",
  perks: [
    "Tout ce qu’il y a dans « Gratuit »",
    "Alertes d’opportunités chaque jour",
    "Alertes sur nos achats et ventes en direct",
    "Analyses détaillées des actions",
    "Accès au Stock Screener avancé",
    "Filtres personnalisés sur les critères financiers (ROIC, PER, PEG, croissance EPS, dette...)",
    "Analyses approfondies des portefeuilles",
    "Portfolio Health Score (notation de votre portefeuille sur 100)",
    "Portfolio Intelligence : analyse de la diversification, des secteurs et des risques",
    "Alertes personnalisées sur les entreprises en Watchlist",
    "Discussion et entraide communautaire",
  ],
};

export const VIP: Offer = {
  id: "vip", name: "VIP", tag: "Premium experience", monthly: 149.99, yearly: 999,
  desc: "Tout Premium + assistant IA personnalisé, recommandations adaptées au portefeuille, alertes individuelles et analyses approfondies.",
  perks: [
    "Tout ce qu’il y a dans « Premium »",
    "Assistant IA personnalisé 24/7",
    "Recommandations personnalisées sur vos investissements",
    "Alertes d’achats et ventes personnalisées sur votre portefeuille",
    "AI Portfolio Copilot : assistant IA qui connaît votre portefeuille et votre stratégie",
    "Analyse approfondie de chaque position",
    "Détection des risques et des concentrations excessives",
    "Suggestions de diversification et de rotation de liquidités",
    "Identification d'opportunités adaptées à votre portefeuille",
    "Rapports personnalisés sur la santé et les performances de votre portefeuille",
  ],
};

export const OFFERS: Offer[] = [PREMIUM, VIP];

export const euro = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`;

/** Année de « Notre #1 stock pick » affichée dans Découvrir. */
export const PICK_YEAR = 2027;

/** Offre de bienvenue : -50 % sur le premier mois de Premium mensuel, pour les comptes créés depuis moins de 7 jours et jamais abonnés. */
export const WELCOME = { percent: 50, days: 7 };
export const welcomePrice = (o: Offer) => Math.round(o.monthly * (100 - WELCOME.percent)) / 100;
