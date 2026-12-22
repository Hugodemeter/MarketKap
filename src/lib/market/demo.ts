import type { AnnualFinancials, Bar, MarketProvider, NewsItem, Profile, Quote } from "./types";

/**
 * Fournisseur de démonstration : entreprises FICTIVES et chiffres générés
 * de façon déterministe. Utilisé quand aucune clé FMP n'est configurée.
 */
type Co = { t: string; n: string; s: string; i: string; d: string; rev: number; g: number; nm: number; fm: number; sh: number; bb: number; po: number; de: number; pe: number; v: number };

const CO: Co[] = [
  { t: "NOVA", n: "Novaterra Systems", s: "Technologie", i: "Logiciels", d: "Logiciels de gestion en cloud pour PME : comptabilité, paie et facturation, vendus par abonnement.", rev: 1.6, g: 0.17, nm: 0.21, fm: 0.29, sh: 410, bb: 0.01, po: 0, de: -0.3, pe: 36, v: 0.3 },
  { t: "HLX", n: "Helix Biotherapeutics", s: "Santé", i: "Biotechnologie", d: "Laboratoire de thérapies géniques ciblant les maladies rares, deux produits commercialisés.", rev: 3.2, g: 0.11, nm: 0.16, fm: 0.19, sh: 220, bb: 0, po: 0.25, de: 0.4, pe: 24, v: 0.34 },
  { t: "ORB", n: "Orbis Logistics", s: "Industrie", i: "Logistique", d: "Opérateur d'entrepôts automatisés et de transport du dernier kilomètre en Europe.", rev: 8.4, g: 0.07, nm: 0.06, fm: 0.07, sh: 150, bb: 0.015, po: 0.35, de: 1.1, pe: 17, v: 0.24 },
  { t: "LUME", n: "Lumen Grid Energy", s: "Services publics", i: "Énergies renouvelables", d: "Producteur d'électricité solaire et éolienne avec contrats d'achat à long terme.", rev: 5.1, g: 0.09, nm: 0.12, fm: 0.1, sh: 600, bb: 0, po: 0.6, de: 2.4, pe: 19, v: 0.2 },
  { t: "KRT", n: "Kestrel Retail", s: "Consommation cyclique", i: "Distribution spécialisée", d: "Chaîne de magasins de sport et e-commerce, 640 points de vente.", rev: 11.8, g: 0.04, nm: 0.045, fm: 0.05, sh: 300, bb: 0.025, po: 0.45, de: 0.6, pe: 13, v: 0.27 },
  { t: "AQV", n: "Aquavia Water", s: "Services publics", i: "Eau", d: "Gestion de réseaux d'eau potable et d'assainissement sous concession.", rev: 6.3, g: 0.05, nm: 0.11, fm: 0.09, sh: 520, bb: 0, po: 0.65, de: 1.9, pe: 22, v: 0.16 },
  { t: "VRD", n: "Verdane Foods", s: "Consommation de base", i: "Agroalimentaire", d: "Marques de produits laitiers et végétaux distribuées dans 40 pays.", rev: 9.6, g: 0.06, nm: 0.09, fm: 0.1, sh: 380, bb: 0.008, po: 0.55, de: 0.9, pe: 21, v: 0.18 },
  { t: "QBT", n: "Qubit Semiconductors", s: "Technologie", i: "Semi-conducteurs", d: "Conception de puces pour l'IA embarquée et l'automobile, modèle sans usine.", rev: 2.4, g: 0.24, nm: 0.24, fm: 0.22, sh: 510, bb: 0.005, po: 0.08, de: -0.4, pe: 42, v: 0.42 },
  { t: "SYLV", n: "Sylvane Robotics", s: "Industrie", i: "Automatisation", d: "Robots collaboratifs et logiciels de pilotage pour les usines de taille moyenne.", rev: 0.42, g: 0.22, nm: 0.1, fm: 0.12, sh: 120, bb: 0, po: 0, de: -0.2, pe: 38, v: 0.38 },
  { t: "MERI", n: "Meridia Diagnostics", s: "Santé", i: "Diagnostic", d: "Tests de diagnostic moléculaire rapides pour les hôpitaux et laboratoires.", rev: 0.35, g: 0.2, nm: 0.14, fm: 0.16, sh: 90, bb: 0.005, po: 0, de: -0.1, pe: 34, v: 0.36 },
  { t: "CYPH", n: "Cypherline Security", s: "Technologie", i: "Cybersécurité", d: "Plateforme de cybersécurité pour les infrastructures critiques européennes, vendue par abonnement.", rev: 0.28, g: 0.26, nm: 0.09, fm: 0.18, sh: 140, bb: 0, po: 0, de: -0.5, pe: 48, v: 0.44 },
  { t: "ALTR", n: "Altura Payments", s: "Finance", i: "Paiements", d: "Solutions de paiement en ligne et en magasin pour les commerçants indépendants.", rev: 0.6, g: 0.19, nm: 0.12, fm: 0.15, sh: 200, bb: 0.01, po: 0, de: 0.1, pe: 30, v: 0.35 },
  { t: "HYDR", n: "Hydrogenix", s: "Énergie", i: "Hydrogène", d: "Électrolyseurs industriels et stations hydrogène pour la mobilité lourde.", rev: 0.25, g: 0.28, nm: 0.03, fm: 0.02, sh: 300, bb: -0.04, po: 0, de: 0.3, pe: 70, v: 0.55 },
  { t: "OPTI", n: "Optiva Lasers", s: "Technologie", i: "Photonique", d: "Lasers de précision pour la microélectronique et le médical.", rev: 0.5, g: 0.17, nm: 0.15, fm: 0.17, sh: 60, bb: 0.01, po: 0.15, de: -0.2, pe: 29, v: 0.33 },
  { t: "TERR", n: "Terranova Agritech", s: "Consommation de base", i: "Agriculture de précision", d: "Capteurs, drones et logiciels d'agriculture de précision pour les exploitations céréalières.", rev: 0.3, g: 0.21, nm: 0.08, fm: 0.1, sh: 110, bb: 0, po: 0, de: 0, pe: 36, v: 0.4 },
  { t: "VELO", n: "Velocity Mobility", s: "Consommation cyclique", i: "Mobilité électrique", d: "Vélos et scooters électriques premium, vendus en ligne et en réseau de concessionnaires.", rev: 0.7, g: 0.18, nm: 0.07, fm: 0.06, sh: 160, bb: 0, po: 0, de: 0.2, pe: 27, v: 0.42 },
  { t: "MEDI", n: "Medisphere Clinics", s: "Santé", i: "Cliniques spécialisées", d: "Réseau de cliniques d'ophtalmologie et de chirurgie ambulatoire en Europe du Sud.", rev: 0.9, g: 0.16, nm: 0.09, fm: 0.1, sh: 140, bb: 0, po: 0.2, de: 1.2, pe: 25, v: 0.28 },
  { t: "DATN", n: "Datanest Cloud", s: "Technologie", i: "Centres de données", d: "Centres de données régionaux à basse consommation et hébergement souverain.", rev: 0.45, g: 0.25, nm: 0.11, fm: 0.05, sh: 180, bb: -0.03, po: 0, de: 1.5, pe: 40, v: 0.4 },
  { t: "LINQ", n: "Linqua Education", s: "Services de communication", i: "Éducation en ligne", d: "Plateforme d'apprentissage des langues pour les entreprises et les écoles.", rev: 0.22, g: 0.23, nm: 0.12, fm: 0.2, sh: 75, bb: 0.005, po: 0, de: -0.4, pe: 33, v: 0.43 },
  { t: "ARCT", n: "Arctica Marine", s: "Industrie", i: "Équipements maritimes", d: "Propulsion électrique et systèmes de navigation pour les navires de service.", rev: 0.55, g: 0.16, nm: 0.1, fm: 0.11, sh: 85, bb: 0.01, po: 0.2, de: 0.3, pe: 24, v: 0.3 },
  { t: "BIOS", n: "Biosynth Materials", s: "Matériaux", i: "Chimie verte", d: "Polymères biosourcés pour l'emballage et le textile.", rev: 0.65, g: 0.15, nm: 0.08, fm: 0.07, sh: 130, bb: 0, po: 0.1, de: 0.6, pe: 26, v: 0.34 },
  { t: "PIXL", n: "Pixelforge Studios", s: "Services de communication", i: "Jeux vidéo", d: "Studio de jeux vidéo indépendant, catalogue de franchises sur console et PC.", rev: 0.4, g: 0.14, nm: 0.16, fm: 0.18, sh: 95, bb: 0.01, po: 0, de: -0.6, pe: 22, v: 0.45 },
  { t: "GRDX", n: "Gridex Infrastructure", s: "Industrie", i: "Réseaux électriques", d: "Câbles, transformateurs et services pour la modernisation des réseaux électriques.", rev: 1.8, g: 0.13, nm: 0.08, fm: 0.08, sh: 210, bb: 0.01, po: 0.3, de: 0.5, pe: 23, v: 0.26 },
  { t: "SOLE", n: "Solenne Beauté", s: "Consommation de base", i: "Cosmétiques", d: "Marques de cosmétiques naturels distribuées en pharmacie et en ligne.", rev: 0.8, g: 0.12, nm: 0.13, fm: 0.14, sh: 70, bb: 0.01, po: 0.35, de: -0.1, pe: 28, v: 0.24 },
  { t: "NAVI", n: "Navigis Aerospace", s: "Industrie", i: "Aéronautique", d: "Équipements de cabine et pièces de moteurs pour les avionneurs.", rev: 2.6, g: 0.1, nm: 0.08, fm: 0.07, sh: 190, bb: 0.005, po: 0.3, de: 0.7, pe: 22, v: 0.3 },
  { t: "FINX", n: "Finexia Bank", s: "Finance", i: "Banque en ligne", d: "Banque en ligne pour les particuliers et les indépendants, 4 millions de clients.", rev: 1.1, g: 0.14, nm: 0.2, fm: 0.22, sh: 260, bb: 0.01, po: 0.3, de: 0, pe: 15, v: 0.33 },
  { t: "TIDE", n: "Tidewave Offshore", s: "Énergie", i: "Éolien en mer", d: "Installation et maintenance de parcs éoliens en mer.", rev: 1.4, g: 0.11, nm: 0.06, fm: 0.04, sh: 230, bb: -0.02, po: 0.2, de: 1.8, pe: 20, v: 0.35 },
  { t: "CASA", n: "Casavia Immobilier", s: "Immobilier", i: "Foncières", d: "Foncière spécialisée dans les résidences étudiantes et seniors.", rev: 0.9, g: 0.06, nm: 0.3, fm: 0.25, sh: 120, bb: 0, po: 0.8, de: 6, pe: 16, v: 0.2 },
  { t: "PRIM", n: "Primalis Assurances", s: "Finance", i: "Assurance", d: "Assureur dommages et prévoyance pour les professions libérales.", rev: 4.2, g: 0.05, nm: 0.09, fm: 0.1, sh: 310, bb: 0.01, po: 0.55, de: 0.2, pe: 11, v: 0.18 },
  { t: "TELC", n: "Telcora Networks", s: "Services de communication", i: "Télécoms", d: "Opérateur de fibre optique et de téléphonie mobile en Europe centrale.", rev: 7.5, g: 0.03, nm: 0.08, fm: 0.12, sh: 900, bb: 0, po: 0.7, de: 2.2, pe: 14, v: 0.17 },
  { t: "FERR", n: "Ferralis Steel", s: "Matériaux", i: "Acier", d: "Aciers spéciaux pour l'automobile et l'énergie.", rev: 9.2, g: 0.02, nm: 0.05, fm: 0.04, sh: 400, bb: 0.01, po: 0.3, de: 0.6, pe: 8, v: 0.32 },
  { t: "GUST", n: "Gustavo Restauration", s: "Consommation cyclique", i: "Restauration", d: "Chaînes de restauration rapide et de cafés, 1 200 établissements.", rev: 2.1, g: 0.08, nm: 0.07, fm: 0.08, sh: 180, bb: 0.01, po: 0.4, de: 1.3, pe: 21, v: 0.25 },
  { t: "OCTA", n: "Octavia Software", s: "Technologie", i: "Logiciels", d: "Logiciels de conception pour l'architecture et le bâtiment (BIM).", rev: 0.5, g: 0.18, nm: 0.18, fm: 0.24, sh: 100, bb: 0.01, po: 0, de: -0.5, pe: 39, v: 0.34 },
  { t: "VIVA", n: "Vivalia Pet Care", s: "Consommation de base", i: "Animaux de compagnie", d: "Alimentation premium et cliniques vétérinaires pour animaux de compagnie.", rev: 0.75, g: 0.17, nm: 0.09, fm: 0.1, sh: 105, bb: 0, po: 0.1, de: 0.8, pe: 30, v: 0.3 },
  { t: "ECHO", n: "Echologic Recycling", s: "Industrie", i: "Recyclage", d: "Recyclage des batteries et des déchets électroniques.", rev: 0.32, g: 0.24, nm: 0.07, fm: 0.06, sh: 125, bb: -0.01, po: 0, de: 0.5, pe: 41, v: 0.46 },
  { t: "LUXR", n: "Luxora Maison", s: "Consommation cyclique", i: "Luxe", d: "Maroquinerie et accessoires de luxe, 120 boutiques en propre.", rev: 1.3, g: 0.13, nm: 0.18, fm: 0.17, sh: 90, bb: 0.01, po: 0.4, de: -0.2, pe: 32, v: 0.26 },
  { t: "NEUR", n: "Neurova Therapeutics", s: "Santé", i: "Biotechnologie", d: "Traitements des maladies neurodégénératives, un produit en phase 3.", rev: 0.12, g: 0.35, nm: 0.02, fm: -0.05, sh: 200, bb: -0.06, po: 0, de: -0.8, pe: 90, v: 0.6 },
  { t: "STRA", n: "Stratos Satellites", s: "Industrie", i: "Spatial", d: "Constellation de nanosatellites d'observation de la Terre et services de données.", rev: 0.2, g: 0.3, nm: 0.06, fm: 0.04, sh: 150, bb: -0.02, po: 0, de: 0.2, pe: 55, v: 0.5 },
  { t: "KAPI", n: "Kapital Gestion", s: "Finance", i: "Gestion d'actifs", d: "Société de gestion indépendante spécialisée dans les petites et moyennes valeurs.", rev: 0.38, g: 0.12, nm: 0.25, fm: 0.27, sh: 50, bb: 0.01, po: 0.6, de: -0.3, pe: 17, v: 0.28 },
  { t: "THER", n: "Thermea Habitat", s: "Industrie", i: "Rénovation énergétique", d: "Pompes à chaleur et isolation pour la rénovation des logements.", rev: 0.85, g: 0.19, nm: 0.08, fm: 0.09, sh: 115, bb: 0, po: 0.15, de: 0.4, pe: 27, v: 0.36 },
];

const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Gen = { fin: AnnualFinancials[]; bars: Bar[] };
const cache = new Map<string, Gen>();

function gen(c: Co): Gen {
  const hit = cache.get(c.t);
  if (hit) return hit;
  const k = CO.indexOf(c);
  const r = rng(k * 977 + 13);
  const lastYear = new Date().getFullYear() - 1;
  const fin: AnnualFinancials[] = [];
  let rev = c.rev * 1e9;
  for (let i = 0; i < 10; i++) {
    const year = lastYear - 9 + i;
    if (i) rev *= 1 + c.g + (r() - 0.5) * c.g * 0.9 - (year === 2020 ? c.g * 0.8 : 0);
    const nm = Math.max(0.005, c.nm + (r() - 0.5) * 0.03 + (i - 5) * 0.002);
    const netIncome = rev * nm;
    const sharesOut = c.sh * 1e6 * (1 - c.bb) ** i;
    const ocf = rev * (c.fm + 0.04 + (r() - 0.5) * 0.03);
    const capex = -rev * 0.04;
    const gm = Math.min(0.9, nm * 2.4 + 0.15 + (r() - 0.5) * 0.02);
    const netDebt = rev * c.de * (1 - i * 0.03);
    const cash = rev * 0.12;
    fin.push({
      year, revenue: rev, grossProfit: rev * gm, operatingIncome: netIncome * 1.32, netIncome,
      eps: netIncome / sharesOut, sharesOut, operatingCashFlow: ocf, capex, freeCashFlow: ocf + capex,
      dividendsPaid: netIncome * c.po * (0.9 + r() * 0.1), buybacks: sharesOut * c.bb * 20,
      cash, totalDebt: Math.max(0, netDebt + cash), totalEquity: rev * (0.45 + i * 0.02),
    });
  }
  // Cours : marche aléatoire géométrique sur ~5 ans de jours ouvrés, recalée sur un PER cible.
  const days: Date[] = [];
  const d = new Date();
  d.setDate(d.getDate() - 1);
  while (days.length < 1300) {
    const w = d.getDay();
    if (w && w < 6) days.unshift(new Date(d));
    d.setDate(d.getDate() - 1);
  }
  const target = fin[9].eps * c.pe * (1 + (r() - 0.5) * 0.25);
  const mu = Math.log(1 + c.g * 0.9) / 252, sd = c.v / Math.sqrt(252);
  const closes = [1];
  for (let i = 1; i < days.length; i++) {
    const z = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
    closes.push(closes[i - 1] * Math.exp(mu - (sd * sd) / 2 + sd * z));
  }
  const scale = target / closes[closes.length - 1];
  const bars: Bar[] = days.map((day, i) => {
    const close = closes[i] * scale;
    const open = (closes[i - 1] ?? closes[i]) * scale;
    const spread = close * sd * (0.4 + r() * 0.8);
    return { time: iso(day), open, close, high: Math.max(open, close) + spread * r(), low: Math.min(open, close) - spread * r(), volume: Math.round(c.sh * 1e6 * 0.004 * (0.5 + r())) };
  });
  const out = { fin, bars };
  cache.set(c.t, out);
  return out;
}

const find = (s: string) => CO.find((c) => c.t === s.toUpperCase());

export const demoProvider: MarketProvider = {
  id: "demo",
  async search(q) {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return CO.filter((c) => c.t.toLowerCase().includes(s) || c.n.toLowerCase().includes(s)).map((c) => ({ symbol: c.t, name: c.n, exchange: "DEMO", currency: "EUR" }));
  },
  async featured() {
    return CO.slice(0, 8).map((c) => c.t);
  },
  async universe() {
    return CO.map((c) => c.t);
  },
  async news(symbol) {
    const c = find(symbol);
    if (!c) return [];
    const r = rng(CO.indexOf(c) * 131 + 7);
    const { fin } = gen(c);
    const l = fin[9], p = fin[8];
    const g = l.revenue / p.revenue - 1;
    const items: [string, string][] = [
      [`${c.n} publie un chiffre d'affaires annuel en hausse de ${(g * 100).toFixed(1).replace(".", ",")} %`, `Le groupe confirme ses objectifs à moyen terme et met en avant la solidité de sa marge opérationnelle dans l'activité ${c.i.toLowerCase()}.`],
      [`${c.n} annonce un plan d'investissement de ${Math.round(l.revenue * 0.06 / 1e6)} M€ sur trois ans`, `Le projet vise à augmenter les capacités et à accélérer l'innovation. La direction attend les premiers effets sur les résultats dès l'an prochain.`],
      [`Nouveau partenariat stratégique pour ${c.n}`, `L'accord, conclu pour cinq ans, doit ouvrir de nouveaux marchés en Europe du Nord et en Amérique du Nord.`],
      [`${c.n} ${c.bb > 0 ? "prolonge son programme de rachat d'actions" : "maintient sa politique de dividende"}`, c.bb > 0 ? "Le conseil d'administration autorise de nouveaux rachats, signe de confiance dans la génération de trésorerie." : `Le dividende proposé représente environ ${Math.round(c.po * 100)} % du résultat net.`],
      [`Journée investisseurs : ${c.n} détaille sa feuille de route`, "La société présente trois priorités : croissance organique, discipline sur les coûts et acquisitions ciblées."],
    ];
    const d = new Date();
    return items.map(([title, summary], i) => {
      d.setDate(d.getDate() - Math.round(4 + r() * 20));
      return { title, summary, date: iso(d), source: "Démo (fictif)" } satisfies NewsItem;
    });
  },
  async profile(symbol) {
    const c = find(symbol);
    if (!c) return null;
    return { symbol: c.t, name: c.n, exchange: "DEMO", currency: "EUR", sector: c.s, industry: c.i, country: "FR", description: c.d } satisfies Profile;
  },
  async quotes(symbols) {
    return symbols.flatMap((s) => {
      const c = find(s);
      if (!c) return [];
      const { bars, fin } = gen(c);
      const last = bars[bars.length - 1].close, prev = bars[bars.length - 2].close;
      const year = bars.slice(-252).map((b) => b.close);
      return [{ symbol: c.t, name: c.n, price: last, change: last - prev, changePct: last / prev - 1, marketCap: last * fin[9].sharesOut, yearHigh: Math.max(...year), yearLow: Math.min(...year), currency: "EUR" } satisfies Quote];
    });
  },
  async history(symbol, years = 5) {
    const c = find(symbol);
    return c ? gen(c).bars.slice(-Math.round(years * 252)) : [];
  },
  async financials(symbol, period = "annual") {
    const c = find(symbol);
    if (!c) return [];
    const fin = gen(c).fin;
    if (period === "annual") return fin;
    // Trimestres fictifs : l'année répartie avec une légère saisonnalité, sur les 4 derniers exercices.
    const W = [0.23, 0.245, 0.25, 0.275];
    const flow = ["revenue", "grossProfit", "operatingIncome", "netIncome", "eps", "operatingCashFlow", "capex", "freeCashFlow", "dividendsPaid", "buybacks"] as const;
    return fin.slice(-4).flatMap((f) => W.map((w, q) => {
      const x = { ...f, year: f.year, label: `T${q + 1} ${f.year}` };
      for (const k of flow) x[k] = f[k] * w;
      return x;
    }));
  },
  logo() {
    return undefined;
  },
  async fx(from, to) {
    if (from === to) return 1;
    const usd: Record<string, number> = { EUR: 1.08, USD: 1, GBP: 1.27, CHF: 1.13, CAD: 0.73, JPY: 0.0067, SEK: 0.095, NOK: 0.093, DKK: 0.145, AUD: 0.66, HKD: 0.128, PLN: 0.25, ILS: 0.27 };
    return (usd[from] ?? NaN) / (usd[to] ?? NaN); // devise inconnue : pas de conversion plutôt qu'une fausse
  },
};
