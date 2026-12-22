/** Affichage de l'offre « programme » (Premium offert plusieurs mois, puis prélèvement mensuel). */
export const monthsOf = (days: number) => Math.floor((days + 4) / 30.5);
export const frDate = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
