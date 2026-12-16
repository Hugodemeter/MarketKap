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
    return CO.map((c) => c.t);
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
  async financials(symbol) {
    const c = find(symbol);
    return c ? gen(c).fin : [];
  },
  async fx(from, to) {
    if (from === to) return 1;
    const usd: Record<string, number> = { EUR: 1.08, USD: 1, GBP: 1.27, CHF: 1.13, CAD: 0.73, JPY: 0.0067 };
    return (usd[from] ?? 1) / (usd[to] ?? 1);
  },
};
