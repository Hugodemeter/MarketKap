/** Modèle freemium : un compte gratuit, et une seule offre payante (Premium). Prix en euros TTC. */
export type Offer = { id: "premium"; name: string; desc: string; daily: number; monthly: number; perks: string[] };

/** 0,99 € par jour, prélevé une fois par mois (30 jours) pour limiter les frais de carte. */
export const PREMIUM: Offer = {
  id: "premium", name: "Premium", desc: "La méthode complète, au moment où ça compte.", daily: 0.99, monthly: 29.7,
  perks: [
    "Notre Top Pick de la semaine",
    "Le stock pick du jour et le récap de la semaine",
    "Alertes sur nos meilleures actions en direct",
    "Le conseiller IA branché à ton portefeuille",
  ],
};

export const FREE = {
  name: "Gratuit", desc: "Pour suivre ton portefeuille et découvrir la méthode.",
  perks: ["Portefeuille et P&L en temps réel", "Fiches de 8 000 entreprises et 18 000 ETF", "Explorer et filtres de la méthode", "Anciens stock picks"],
};

export const OFFERS: Offer[] = [PREMIUM];

export const euro = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`;

/** Année de « Notre #1 stock pick » affichée dans Découvrir. */
export const PICK_YEAR = 2027;
