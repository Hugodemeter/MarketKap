/** Identité légale de l'éditeur, affichée dans les mentions légales et les CGV. À remplir avec les informations de Hugo (Scale Investor). */
export const LEGAL = {
  company: "",      // raison sociale et forme (ex. « Scale Investor SAS »)
  address: "",      // adresse du siège
  registration: "", // n° d'immatriculation (SIREN / RCS ou équivalent du pays)
  vat: "",          // n° de TVA intracommunautaire, ou « TVA non applicable, art. 293 B du CGI »
  director: "",     // directeur de la publication
  mediator: "",     // médiateur de la consommation (nom + site), obligatoire pour vendre à des particuliers en France
  email: "",        // adresse de contact client
  host: "Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis",
  updated: "19 décembre 2026",
};

export const legalOr = (v: string) => v || "à compléter";
export const legalReady = () => !!(LEGAL.company && LEGAL.address && LEGAL.registration && LEGAL.email);
