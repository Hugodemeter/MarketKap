/** Libellés français des activités et des pays du référentiel (la source est en anglais), et régions des filtres. */
export const ACTIVITE: Record<string, string> = {
  "Mining & Metals": "Mines et métaux", "Capital Markets": "Services financiers", Biotechnology: "Biotechnologie", Software: "Logiciels", Banks: "Banques",
  Machinery: "Machines", "Oil, Gas & Fuels": "Pétrole et gaz", "Real Estate Development & Services": "Immobilier", Pharmaceuticals: "Pharmacie",
  Chemicals: "Chimie", "Food Products": "Alimentation", "Hospitality & Leisure": "Hôtellerie et loisirs", "Electronic Components & Instruments": "Composants électroniques",
  "Construction & Engineering": "Construction", "Apparel & Luxury Goods": "Mode et luxe", "Medical Devices & Supplies": "Matériel médical", "IT Services": "Services informatiques",
  "Semiconductors & Chip Equipment": "Semi-conducteurs", "Electrical Equipment": "Équipement électrique", "Fixed & Integrated Telecom": "Télécoms", "Wireless Telecom": "Télécoms",
  "Professional Services": "Services aux entreprises", Insurance: "Assurance", "Specialty Retail": "Magasins spécialisés", "Auto Parts": "Équipement automobile",
  Entertainment: "Divertissement", Media: "Médias", "Health Care Providers": "Soins de santé", "Payments & Specialty Finance": "Paiements", "Commercial Services": "Services aux entreprises",
  "Household Durables": "Équipement de la maison", "Networking & Communications Equipment": "Équipement réseau", "Consumer Lending": "Crédit", "General & Online Retail": "Commerce en ligne",
  "Aerospace & Defense": "Défense et aéronautique", Beverages: "Boissons", "Grocery & Drug Retail": "Supermarchés et pharmacies", "Power Producers & Renewables": "Énergies renouvelables",
  "Oilfield Services & Equipment": "Services pétroliers", "Electric Utilities": "Électricité", Automobiles: "Automobile", "Building Products": "Équipement du bâtiment",
  "Internet Media & Services": "Internet", "Computers & Hardware": "Matériel informatique", "Building Materials": "Matériaux de construction", Shipping: "Transport maritime",
  Conglomerates: "Conglomérat", "Multi-Sector Holdings": "Conglomérat", "Freight & Logistics": "Logistique", Packaging: "Emballage", "Paper & Wood Products": "Papier et bois",
  "Health Care Technology": "Technologie de santé", "Industrial Distribution & Rental": "Distribution industrielle", "Household Products": "Produits ménagers",
  "Rail & Road Transport": "Transport terrestre", "Consumer Services": "Services aux particuliers", "Diversified REITs": "Foncière diversifiée",
  "Transport Infrastructure": "Infrastructures de transport", Airlines: "Compagnies aériennes", "Multi-Utilities": "Services collectifs", "Retail REITs": "Foncière commerciale",
  "Gas Utilities": "Distribution de gaz", "Personal Care": "Cosmétiques", "Leisure Products": "Articles de loisirs", "Life Science Tools": "Outils de laboratoire",
  "Water Utilities": "Eau", "Mortgage REITs": "Crédit immobilier", "Mortgage Finance": "Crédit immobilier", "Office REITs": "Foncière de bureaux", "Residential REITs": "Foncière résidentielle",
  "Specialty REITs": "Foncière spécialisée", "Industrial REITs": "Foncière logistique", Tobacco: "Tabac", "Hotel REITs": "Foncière hôtelière", "Health Care REITs": "Foncière de santé",
  "Wholesale Distributors": "Distribution", "Distillers & Vintners": "Vins et spiritueux", "Financial Exchanges & Data": "Bourses et données",
};

type Region = "europe" | "asie" | "ameriques" | "autres";
export const REGIONS: { key: Region; name: string }[] = [
  { key: "europe", name: "Europe" }, { key: "ameriques", name: "Amériques" }, { key: "asie", name: "Asie et Pacifique" }, { key: "autres", name: "Moyen-Orient et Afrique" },
];
const P = (region: Region, list: string) => Object.fromEntries(list.split(",").map((x) => { const [en, fr] = x.split("="); return [en, { fr: fr ?? en, region }]; }));
/** Pays de la société (nom anglais de la source) → nom français et région. */
export const PAYS: Record<string, { fr: string; region: Region }> = {
  ...P("europe", "France,Germany=Allemagne,United Kingdom=Royaume-Uni,Switzerland=Suisse,Netherlands=Pays-Bas,Italy=Italie,Spain=Espagne,Belgium=Belgique,Luxembourg,Portugal,Sweden=Suède,Norway=Norvège,Denmark=Danemark,Finland=Finlande,Iceland=Islande,Austria=Autriche,Ireland=Irlande,Poland=Pologne,Greece=Grèce,Czech Republic=Tchéquie,Hungary=Hongrie,Estonia=Estonie,Latvia=Lettonie,Lithuania=Lituanie,Turkey=Turquie,Monaco,Malta=Malte,Cyprus=Chypre,Guernsey=Guernesey,Jersey,Isle of Man=Île de Man,Gibraltar,Liechtenstein,Faroe Islands=Îles Féroé"),
  ...P("asie", "Japan=Japon,China=Chine,Hong Kong,South Korea=Corée du Sud,Taiwan=Taïwan,India=Inde,Singapore=Singapour,Thailand=Thaïlande,Malaysia=Malaisie,Indonesia=Indonésie,Philippines,Macau=Macao,Kazakhstan,Cambodia=Cambodge,Australia=Australie,New Zealand=Nouvelle-Zélande"),
  ...P("ameriques", "United States=États-Unis,Canada,Brazil=Brésil,Mexico=Mexique,Chile=Chili,Argentina=Argentine,Peru=Pérou,Colombia=Colombie,Uruguay,Panama,Costa Rica,Puerto Rico=Porto Rico,Bermuda=Bermudes,Bahamas,Cayman Islands=Îles Caïmans,British Virgin Islands=Îles Vierges britanniques"),
  ...P("autres", "Israel=Israël,Saudi Arabia=Arabie saoudite,Qatar,United Arab Emirates=Émirats arabes unis,South Africa=Afrique du Sud,Jordan=Jordanie,Mauritius=Maurice"),
};

const LEGAL = /[\s,]+(?:\(?publ\)?|inc|incorporated|corp|corporation|co|company|ltd|limited|plc|public limited company|public company limited|s\.?a\.?|s\.?e\.?|n\.?v\.?|a\.?g\.?|s\.?p\.?a\.?|a\/s|asa|ab|oyj|kgaa|aktiengesellschaft|soci[eé]t[eé] europ[eé]enne|soci[eé]t[eé] anonyme|s\.?a\.?b\.? de c\.?v\.?|tbk|bhd|berhad|class [a-c]|sponsored adr)\.?$/i;
/** Nom sans forme juridique, pour les listes : « Tencent Holdings Limited » → « Tencent Holdings ». */
export function shortName(name: string) {
  let n = name.trim(), p = "";
  while (n !== p) { p = n; n = n.replace(LEGAL, "").trim() || p; }
  return n.replace(/^The /, "").replace(/[,&]$/, "").trim();
}
