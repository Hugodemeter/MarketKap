import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { eq, sql } from "drizzle-orm";
import { jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { cikOf } from "@/lib/market/sec";
import { yahoo } from "@/lib/market/catalog";
import type { AnnualFinancials } from "@/lib/market/types";
import { usdRates } from "@/lib/market/rates";
import { usdEarnings, usdFin, usdQuote } from "@/lib/market/usd";
import { aiEnabled, makeClient, model } from "@/lib/ai";

/**
 * Note de recherche de chaque stock pick (demande de Hugo, 19/12/2026) :
 * titre « ACTION - Objectif : $XXX », introduction, pilier 1 (marché), pilier 2 (fondamentaux), objectif, risques, verdict.
 * Chaque chiffre important porte un lien vers sa source ; un lien qui ne vient pas d'une page réellement consultée est retiré.
 *
 * Table créée à l'exécution (CREATE TABLE IF NOT EXISTS), hors du journal drizzle, pour ne pas entrer en conflit
 * avec les migrations des autres chantiers menés en parallèle sur la même branche.
 */
export const pickReports = pgTable("pick_reports", {
  callId: uuid("call_id").primaryKey(),
  body: text("body"),
  /** Version précédente, pour revenir en arrière après une régénération. */
  prev: text("prev"),
  /** pending (rédaction en cours), ok, error. */
  status: text("status").notNull().default("ok"),
  error: text("error"),
  /** Dernière période publiée au moment de la rédaction (« T3 2026 » ou « 2025 ») : sert à repérer de nouveaux résultats. */
  basis: text("basis"),
  sources: jsonb("sources"),
  /** true : rédigée par l'IA avec recherche web ; false : trame tirée des comptes. */
  ai: text("ai"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  generatedAt: timestamp("generated_at", { withTimezone: true }),
  editedAt: timestamp("edited_at", { withTimezone: true }),
});
export type PickReport = typeof pickReports.$inferSelect;
export type Source = { title: string; url: string };

let ensured: Promise<void> | null = null;
export function ensureReports() {
  ensured ??= (async () => {
    const db = await getDb();
    await db.execute(sql`CREATE TABLE IF NOT EXISTS pick_reports (
      call_id uuid PRIMARY KEY REFERENCES calls(id) ON DELETE CASCADE,
      body text, prev text, status text NOT NULL DEFAULT 'ok', error text, basis text, sources jsonb, ai text,
      started_at timestamptz, generated_at timestamptz, edited_at timestamptz)`);
  })().catch((e) => { ensured = null; throw e; });
  return ensured;
}

export async function getReport(callId: string): Promise<PickReport | null> {
  await ensureReports();
  const [r] = await (await getDb()).select().from(pickReports).where(eq(pickReports.callId, callId));
  return r ?? null;
}

/* ---------- Titre ---------- */

const SYM: Record<string, string> = { USD: "$", GBP: "£", CAD: "C$", AUD: "A$", HKD: "HK$", SGD: "S$" };
/** 250 → « $250 », 34.5 → « $34,50 », en euros « 65 € ». */
export function fmtTarget(v: number, currency: string) {
  const n = v.toLocaleString("fr-FR", { minimumFractionDigits: v >= 100 || Number.isInteger(v) ? 0 : 2, maximumFractionDigits: v >= 100 ? 0 : 2 }).replace(/\u202f|\u00a0/g, " ");
  if (SYM[currency]) return `${SYM[currency]}${n}`;
  return `${n} ${currency === "EUR" ? "€" : currency === "JPY" ? "¥" : currency}`;
}
/** « SOFI - Objectif : $35 » : ticker sans la place de cotation. */
export function reportTitle(symbol: string, target: number | null, currency: string) {
  return `${symbol.split(".")[0].toUpperCase()} - Objectif : ${target ? fmtTarget(target, currency) : "à définir"}`;
}
/** Un titre au format de la note (à recalculer quand l'objectif change). */
export const isReportTitle = (t: string) => /^\S+ - Objectif : /.test(t);

/** Titre affiché en dollars. `rate` : taux du jour de la devise du pick, absent si inconnu (le titre reste alors tel quel). */
export const usdTitle = (c: { title: string; symbol: string; targetPrice: number | null; currency: string }, rate?: number) =>
  rate != null && c.currency !== "USD" && isReportTitle(c.title) ? reportTitle(c.symbol, c.targetPrice && c.targetPrice * rate, "USD") : c.title;

/* ---------- Données publiées ---------- */

const periodOf = (f: AnnualFinancials | undefined) => (f ? f.label ?? String(f.year) : null);

/** Dernière période publiée (trimestre si disponible) : une nouvelle valeur signale de nouveaux résultats. */
export async function latestBasis(symbol: string) {
  const [q, a] = await Promise.all([market.financials(symbol, "quarter").catch(() => []), market.financials(symbol, "annual").catch(() => [])]);
  return periodOf(q.at(-1)) ?? periodOf(a.at(-1));
}

const yoy = (f: AnnualFinancials[], back: number) => { const a = f.at(-1), b = f.at(-1 - back); return a && b?.revenue ? a.revenue / b.revenue - 1 : null; };

/** Pages officielles des comptes : les chiffres tirés des comptes renvoient vers elles. */
async function accountLinks(symbol: string): Promise<Source[]> {
  const out: Source[] = [];
  const cik = await cikOf(symbol).catch(() => 0);
  if (cik) out.push({ title: "Rapports annuels et trimestriels déposés à la SEC (10-K, 10-Q)", url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-&dateb=&owner=include&count=40` });
  const y = encodeURIComponent(yahoo(symbol));
  out.push({ title: "Comptes publiés (Yahoo Finance)", url: `https://finance.yahoo.com/quote/${y}/financials/` });
  return out;
}

/** Dossier chiffré en dollars. `rate` : dollars pour une unité de la devise de cotation (1 si la conversion est impossible). */
async function dossier(symbol: string) {
  const [[quote0], profile, annual0, quarter0, news, ks0, links, st] = await Promise.all([
    market.quotes([symbol]).catch(() => []),
    market.profile(symbol).catch(() => null),
    market.financials(symbol, "annual").catch(() => []),
    market.financials(symbol, "quarter").catch(() => []),
    market.news(symbol).catch(() => []),
    market.keyStats?.(symbol).catch(() => null) ?? Promise.resolve(null),
    accountLinks(symbol),
    market.statements?.(symbol, "annual").catch(() => null) ?? Promise.resolve(null),
  ]);
  const native = quote0?.currency ?? profile?.currency ?? "USD";
  const [fx, rep] = await Promise.all([usdRates(native, 30), usdRates(st?.currency ?? native, 30)]);
  const usd = !!fx && !!rep, rate = usd ? fx.now : 1;
  const quote = quote0 && usd ? usdQuote(quote0, fx) : quote0;
  const annual = usd ? usdFin(annual0, rep) : annual0, quarter = usd ? usdFin(quarter0, rep, 3) : quarter0;
  const ks = ks0 && usd ? { ...ks0, targetPrice: ks0.targetPrice && ks0.targetPrice * rate, earnings: usdEarnings(ks0.earnings, rep) } : ks0;
  return {
    name: profile?.name ?? quote?.name ?? symbol, currency: usd ? "USD" : native, rate,
    /** Croissance du dernier exercice et du dernier trimestre, dans la devise des comptes. */
    growth: { annual: yoy(annual0, 1), quarter: yoy(quarter0, 4) },
    published: st?.currency ?? native,
    quote, profile, annual: annual.slice(-5), quarter: quarter.slice(-8), ks, links,
    news: news.filter((n) => n.url && /^https:\/\//.test(n.url)).slice(0, 10),
  };
}
type Dossier = Awaited<ReturnType<typeof dossier>>;

/* ---------- Liens : seuls ceux réellement consultés restent ---------- */

const norm = (u: string) => { try { const x = new URL(u); x.hash = ""; return (x.host.replace(/^www\./, "") + x.pathname.replace(/\/+$/, "") + x.search).toLowerCase(); } catch { return ""; } };

/** Toutes les URL présentes dans les blocs renvoyés par la recherche et la lecture web. */
function collectUrls(v: unknown, into: Map<string, Source>, title?: string) {
  if (Array.isArray(v)) { for (const x of v) collectUrls(x, into); return; }
  if (!v || typeof v !== "object") return;
  const o = v as Record<string, unknown>;
  if (typeof o.url === "string" && /^https?:\/\//.test(o.url)) {
    const t = typeof o.title === "string" ? o.title : title;
    if (!into.has(norm(o.url)) || t) into.set(norm(o.url), { url: o.url, title: t ?? o.url });
  }
  for (const k of Object.keys(o)) if (k !== "url") collectUrls(o[k], into, typeof o.title === "string" ? o.title : undefined);
}

/** Retire les liens Markdown vers des pages jamais consultées (le texte reste) ; renvoie les sources citées. */
export function verifyLinks(md: string, allowed: Map<string, Source>) {
  const used = new Map<string, Source>();
  let removed = 0;
  const body = md.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label: string, url: string) => {
    const k = norm(url);
    if (!allowed.has(k)) { removed++; return label; }
    used.set(k, { url, title: allowed.get(k)!.title || label });
    return `[${label}](${url})`;
  });
  return { body, sources: [...used.values()], removed };
}

/* ---------- Rédaction ---------- */

const RESEARCH_COMPANY = `Tu prépares le dossier factuel d'une note de recherche actions (Small & Mid Caps, horizon 12-24 mois).
Cherche et LIS les sources, dans cet ordre de priorité : communiqués de résultats et présentations investisseurs de l'entreprise (site investisseurs), rapports annuels et trimestriels (10-K, 10-Q, 20-F, rapports annuels européens), dépôts SEC ; puis Reuters, Bloomberg, CNBC, Barron's, Les Échos, Nasdaq.
Rassemble, pour les 4 derniers trimestres et le dernier exercice :
- croissance du chiffre d'affaires (YoY), BPA (EPS), marges (brute, opérationnelle), EBITDA, résultat opérationnel, free cash flow, trésorerie et dette ;
- demande et traction : nombre de clients, rétention nette ou revenus récurrents s'ils sont publiés, nouveaux marchés, nouveaux produits ;
- contrats remportés, partenariats stratégiques, backlog / carnet de commandes / RPO et son évolution ;
- prévisions officielles (guidance) de la direction, consensus des analystes (BPA attendu, objectifs), prochains catalyseurs datés.
Format de sortie OBLIGATOIRE : une puce par fait, « - fait chiffré (période exacte) — source : URL complète de la page lue ».
Règles : ne note un fait que si tu l'as lu sur une page consultée et recopie l'URL exacte de cette page. Indique « publié » ou « estimation / consensus ». Si une donnée est introuvable (par ex. pas de backlog publié), écris « - Backlog : non publié par l'entreprise ». Aucune conclusion.`;

const RESEARCH_MARKET = `Tu prépares le volet « marché » d'une note de recherche actions (Small & Mid Caps, horizon 12-24 mois).
Cherche et LIS les sources : études de marché (Precedence Research, Grand View Research, MarketsandMarkets, Fortune Business Insights, McKinsey, Gartner, IDC, BCG), présentations investisseurs de l'entreprise (elle y cite souvent son marché adressable), presse financière fiable.
Rassemble : la taille actuelle du marché adressable (TAM) avec l'année, le CAGR prévisionnel avec la période et l'institut, les principaux moteurs de croissance, les tendances structurelles, les concurrents directs et la position de l'entreprise (parts de marché si publiées), ses avantages compétitifs et barrières à l'entrée, les opportunités de gain de parts de marché.
Format de sortie OBLIGATOIRE : une puce par fait, « - fait chiffré (année / période) — source : URL complète de la page lue ».
Règles : ne note un fait que si tu l'as lu sur une page consultée et recopie l'URL exacte. Les estimations des instituts diffèrent souvent : donne la fourchette et les sources. Si une donnée est introuvable, écris-le. Aucune conclusion.`;

const WRITER = `Tu es l'équipe de recherche de Scale Investor, investisseurs professionnels spécialisés dans les Small & Mid Caps, orientés croissance et performance à long terme. Tu rédiges en français une note de recherche qui explique pourquoi l'entreprise représente une opportunité d'investissement pour les 12 à 24 prochains mois.

STRUCTURE EXACTE (Markdown ; titres de niveau 2 « ## » et 3 « ### » uniquement ; pas de titre de niveau 1, le titre de la note est affiché à part) :
## Introduction — la thèse d'investissement
Quelques lignes : l'activité, son positionnement, pourquoi nous y voyons une opportunité, notre horizon, notre objectif de cours. Elle expose clairement notre conviction et donne envie de lire la suite.
## Pilier 1 — Le marché de l'entreprise
Taille du marché (TAM), CAGR prévisionnel, moteurs de croissance, tendances structurelles, position concurrentielle, avantages compétitifs et barrières à l'entrée, opportunités de conquête de parts de marché. Démontrer que le marché est porteur et que l'entreprise a les moyens d'en capter une part significative.
## Pilier 2 — Les fondamentaux de l'entreprise
C'est la partie centrale.
### A. Croissance financière
Chiffre d'affaires (YoY), BPA, marges, EBITDA et résultat opérationnel, free cash flow, endettement et trésorerie.
### B. Demande et traction commerciale
Demande, croissance du nombre de clients, nouveaux marchés et produits, récurrence des revenus si pertinent.
### C. Contrats et backlog
Principaux contrats, partenariats stratégiques, montant et évolution du backlog, visibilité sur les revenus futurs, capacité à convertir les commandes en chiffre d'affaires.
### D. Perspectives de croissance
Prochains catalyseurs, nouveaux produits ou technologies, expansion géographique, gains de parts de marché, perspectives financières à 12-24 mois.
## Pourquoi l'action peut atteindre notre objectif ?
Ce qui peut accélérer la croissance, améliorer les marges, entraîner une revalorisation du multiple ; pourquoi notre horizon est cohérent avec ces catalyseurs. Relie l'objectif à une valorisation explicite et chiffrée (croissance attendue des bénéfices, PER forward, EV/EBITDA, EV/CA ou multiple adapté au secteur), en montrant le calcul. Si l'objectif fixé paraît exigeant au regard de la valorisation, dis-le honnêtement et précise ce qu'il suppose. Ne présente jamais l'objectif comme garanti.
## Les risques à surveiller
Risques financiers, concurrentiels, technologiques, réglementaires, d'exécution, de valorisation. Honnête et objectif.
## Notre verdict
Concis, direct, professionnel : notre conviction, les éléments qui justifient notre intérêt, l'objectif de cours, l'horizon, les éléments à surveiller.

RÈGLES ÉDITORIALES :
- Toujours « nous » ou « on » ; jamais « je », « mon », « ma conviction personnelle ».
- Ton professionnel, analytique, affirmé et accessible ; pas de formules commerciales excessives ni de phrases creuses ; chaque paragraphe apporte une information ou renforce une idée ; phrases courtes.
- Ne pas énumérer des chiffres : expliquer en quoi chaque donnée renforce (ou fragilise) la thèse.
- Listes à puces et **gras** pour les chiffres clés ; aucune image, aucun graphique, aucun tableau.
- Montants de l'entreprise (cours, objectif, chiffre d'affaires, bénéfices, trésorerie, contrats) toujours en dollars américains. Un montant lu dans une autre devise est converti, avec le montant d'origine entre parenthèses ; les croissances restent celles publiées par l'entreprise.
- Chiffres au format français (12,5 %, 3,2 Md$, 450 M€) avec la période concernée à chaque fois (T3 2026, exercice 2025, sur 12 mois glissants…).

SOURCES ET FIABILITÉ (règle fondamentale) :
- Chaque donnée importante porte un lien Markdown cliquable placé juste à côté, par exemple : CA de **1,2 Md$** au T3 2026 (+24 % sur un an) ([communiqué T3 2026](https://…)).
- N'utilise QUE les URL de la liste « URL autorisées » fournie : tout autre lien sera supprimé automatiquement.
- N'invente jamais un chiffre, un contrat, un partenariat ou une prévision. Un fait absent du dossier n'existe pas.
- Distingue clairement les données publiées des estimations et projections (écris « selon le consensus », « nous estimons », « la direction prévoit »).
- Une donnée indisponible est signalée comme telle (« le backlog n'est pas publié »), jamais estimée arbitrairement.
- Les chiffres issus des comptes fournis (JSON) renvoient vers les liens « comptes publiés » de la liste.
- Termine par une section « ## Sources » : liste à puces de tous les liens utilisés, sous la forme « [Titre lisible — média, date](URL) ».

Contenu éducatif publié pour tous nos lecteurs : ne t'adresse pas à la situation personnelle du lecteur. La qualité et la fiabilité priment toujours sur la quantité.`;

/** Une recherche web (recherche + lecture des pages) ; renvoie les notes et toutes les URL réellement consultées. */
async function research(client: Anthropic, system: string, ask: string, allowed: Map<string, Source>, deadline: number) {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: ask }];
  const tools: Anthropic.ToolUnion[] = [
    { type: "web_search_20260318", name: "web_search", max_uses: 8 },
    { type: "web_fetch_20260318", name: "web_fetch", max_uses: 6 },
  ];
  let notes = "";
  for (let i = 0; i < 5 && Date.now() < deadline - 10_000; i++) {
    const res = await client.messages.create(
      { model: model("report"), max_tokens: 16000, system, messages, tools, output_config: { effort: "medium" } },
      { timeout: Math.max(10_000, deadline - Date.now()) },
    );
    collectUrls(res.content, allowed);
    for (const b of res.content) if (b.type === "text") notes += b.text;
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content });
  }
  return notes.trim();
}

const OBJ_RE = /^\s*OBJECTIF_PROPOSE\s*:\s*([\d.,\s]+)\s*$/m;

/** Rédige la note avec Claude : deux recherches web en parallèle (entreprise, marché), puis la rédaction. */
async function writeWithAi(symbol: string, d: Dossier, target: number | null, horizon: string, note?: string) {
  const client = await makeClient();
  const t0 = Date.now(), deadline = t0 + 120_000; // recherche ≤ 2 min ; rédaction ensuite, dans les 5 minutes d'une fonction Vercel
  const allowed = new Map<string, Source>();
  for (const s of [...d.links, ...d.news.map((n) => ({ url: n.url!, title: `${n.title}${n.source ? ` — ${n.source}` : ""}, ${n.date}` }))]) allowed.set(norm(s.url), s);
  const who = `${d.name} (ticker ${symbol.split(".")[0]}${d.profile?.exchange ? `, ${d.profile.exchange}` : ""}${d.profile?.industry ? `, ${d.profile.industry}` : ""})`;
  const [company, mkt] = await Promise.all([
    research(client, RESEARCH_COMPANY, `Entreprise : ${who}. Nous sommes le ${new Date().toLocaleDateString("fr-FR")}. Prépare le dossier.`, allowed, deadline).catch((e) => { console.error("Recherche entreprise :", e instanceof Error ? e.message : e); return ""; }),
    research(client, RESEARCH_MARKET, `Entreprise : ${who}. Activité : ${d.profile?.description?.slice(0, 600) ?? "n.d."}. Prépare le volet marché.`, allowed, deadline).catch((e) => { console.error("Recherche marché :", e instanceof Error ? e.message : e); return ""; }),
  ]);
  if (!company && !mkt) throw new Error("Recherche web indisponible");

  const price = d.quote?.price;
  const facts = {
    entreprise: { nom: d.name, symbole: symbol, secteur: d.profile?.sector, industrie: d.profile?.industry, pays: d.profile?.country, description: d.profile?.description?.slice(0, 1500) },
    cours: { prix: price, devise: d.currency, capitalisation: d.quote?.marketCap, plusHaut52s: d.quote?.yearHigh, plusBas52s: d.quote?.yearLow, date: new Date().toISOString().slice(0, 10) },
    comptesAnnuels: d.annual, comptesTrimestriels: d.quarter,
    analystes: d.ks && { perForward: d.ks.forwardPE, peg: d.ks.peg, objectifMoyen: d.ks.targetPrice, nombre: d.ks.analysts, prochainsResultats: d.ks.earnings.filter((e) => e.epsAct == null).slice(0, 2) },
  };
  const urls = [...allowed.values()].map((s) => `- ${s.url} — ${s.title}`).join("\n");
  const aim = target
    ? `Notre objectif de cours : ${fmtTarget(target, d.currency)}${price ? ` (cours actuel ${fmtTarget(price, d.currency)}, potentiel ${Math.round((target / price - 1) * 100)} %)` : ""}, horizon ${horizon}. Justifie-le par la valorisation.`
    : `Aucun objectif n'a encore été fixé : détermine-le toi-même par une valorisation explicite (bénéfices ou EBITDA attendus à 12-24 mois × multiple justifié par la croissance et les comparables), montre le calcul dans la section « Pourquoi l'action peut atteindre notre objectif ? », horizon ${horizon}. Écris en toute dernière ligne, seule : « OBJECTIF_PROPOSE: 123.45 » (nombre en ${d.currency}, point décimal).`;

  const stream = client.messages.stream({
    model: model("report"), max_tokens: 32000,
    thinking: { type: "adaptive" }, output_config: { effort: "high" },
    system: WRITER,
    messages: [{ role: "user", content: `${aim}\n\n${note ? `Idées de l'équipe à vérifier et intégrer si les sources les confirment : ${note}\n\n` : ""}Comptes et cours publiés (JSON, ${d.currency === "USD" && d.published !== "USD" ? `montants convertis en dollars au taux de chaque période, comptes publiés en ${d.published} ; croissance publiée du chiffre d'affaires : ${pc(d.growth.annual)} sur l'exercice, ${pc(d.growth.quarter)} au dernier trimestre` : `montants en ${d.currency}`}) :\n${JSON.stringify(facts)}\n\nDossier de recherche — entreprise :\n${company || "(rien trouvé)"}\n\nDossier de recherche — marché :\n${mkt || "(rien trouvé)"}\n\nURL autorisées :\n${urls}\n\nRédige la note.` }],
  }, { timeout: Math.max(60_000, 285_000 - (Date.now() - t0)) });
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("Rédaction refusée par le modèle");
  let md = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("").trim();
  let proposed: number | null = null;
  const m = md.match(OBJ_RE);
  if (m) { const v = Number(m[1].replace(/\s/g, "").replace(",", ".")); proposed = v > 0 ? v : null; md = md.replace(OBJ_RE, "").trim(); }
  if (!md.includes("## Pilier 2")) throw new Error("Note incomplète");
  const { body, sources, removed } = verifyLinks(md, allowed);
  if (removed) console.warn(`Note ${symbol} : ${removed} lien(s) non vérifié(s) retiré(s)`);
  return { body, sources, proposed };
}

/* ---------- Trame tirée des comptes (sans IA) ---------- */

const bn = (v: number | null | undefined, cur: string) => {
  if (v == null || !isFinite(v)) return "n.d.";
  const a = Math.abs(v), s = cur === "EUR" ? "€" : cur === "USD" ? "$" : ` ${cur}`;
  const t = a >= 1e9 ? `${(v / 1e9).toFixed(2)} Md${s}` : a >= 1e6 ? `${(v / 1e6).toFixed(0)} M${s}` : `${v.toFixed(0)}${s}`;
  return t.replace(".", ",");
};
const pc = (v: number | null) => (v == null || !isFinite(v) ? "n.d." : `${v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")} %`);

/** Trame structurée à partir des seuls comptes publiés, quand l'IA n'est pas activée : rien n'est inventé, le reste est signalé « à compléter ». */
function factualReport(symbol: string, d: Dossier, target: number | null, horizon: string) {
  const cur = d.currency, a = d.annual, q = d.quarter;
  const la = a.at(-1), pa = a.at(-2), lq = q.at(-1);
  const acc = d.links[0];
  const src = acc ? ` ([${acc.title}](${acc.url}))` : "";
  const { annual: gA, quarter: gQ } = d.growth;
  const todo = "_Donnée non renseignée : à compléter (la recherche automatique n'est pas activée)._";
  const price = d.quote?.price;
  const aim = target ? `**${fmtTarget(target, cur)}**${price ? ` (cours actuel ${fmtTarget(price, cur)}, potentiel ${pc(target / price - 1)})` : ""}` : "**à définir**";
  const fin = [
    la && `- Chiffre d'affaires de **${bn(la.revenue, cur)}** sur l'exercice ${periodOf(la)}${gA != null ? ` (**${pc(gA)}** sur un an)` : ""}${src}.`,
    lq && `- Dernier trimestre publié (${periodOf(lq)}) : chiffre d'affaires de **${bn(lq.revenue, cur)}**${gQ != null ? ` (**${pc(gQ)}** sur un an)` : ""}${src}.`,
    la && `- Marge opérationnelle de **${la.revenue ? pc(la.operatingIncome / la.revenue) : "n.d."}** et résultat opérationnel de **${bn(la.operatingIncome, cur)}** sur l'exercice ${periodOf(la)}${pa?.revenue ? ` (contre ${pc(pa.operatingIncome / pa.revenue)} un an plus tôt)` : ""}${src}.`,
    la && `- BPA de **${la.eps ? la.eps.toFixed(2).replace(".", ",") : "n.d."}**${pa?.eps ? ` (contre ${pa.eps.toFixed(2).replace(".", ",")} l'exercice précédent)` : ""} ; résultat net de **${bn(la.netIncome, cur)}**${src}.`,
    la && `- Free cash flow de **${bn(la.freeCashFlow, cur)}** sur l'exercice ${periodOf(la)}${src}.`,
    la && `- Trésorerie de **${bn(la.cash, cur)}** pour une dette totale de **${bn(la.totalDebt, cur)}** à la clôture ${periodOf(la)}${src}.`,
  ].filter(Boolean).join("\n") || "_Comptes indisponibles pour le moment._";
  const body = `## Introduction — la thèse d'investissement
${d.profile?.description ? d.profile.description.split(/(?<=\.)\s/).slice(0, 2).join(" ") : `${d.name}.`}

Notre objectif de cours : ${aim}, horizon ${horizon}. ${todo}

## Pilier 1 — Le marché de l'entreprise
${todo}

## Pilier 2 — Les fondamentaux de l'entreprise
### A. Croissance financière
${fin}

### B. Demande et traction commerciale
${todo}

### C. Contrats et backlog
${todo}

### D. Perspectives de croissance
${todo}

## Pourquoi l'action peut atteindre notre objectif ?
${d.ks?.forwardPE ? `- PER forward : **${d.ks.forwardPE.toFixed(1).replace(".", ",")}** (consensus des analystes).\n` : ""}${todo}

## Les risques à surveiller
${todo}

## Notre verdict
Objectif de cours ${aim}, horizon ${horizon}. ${todo}

## Sources
${d.links.map((l) => `- [${l.title}](${l.url})`).join("\n")}`;
  return { body, sources: d.links, proposed: null as number | null };
}

/* ---------- Orchestration ---------- */

/** Premier paragraphe de l'introduction, en texte brut : sert de thèse courte dans les listes et cartes. */
export function introOf(md: string) {
  const sec = md.split(/^## /m).find((s) => /^Introduction/i.test(s)) ?? md;
  const para = sec.split("\n").slice(1).join("\n").split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !p.startsWith("_")) ?? "";
  return para.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|__/g, "").replace(/^[-*]\s+/gm, "").slice(0, 900);
}

const PENDING_MS = 6 * 60_000;

/**
 * Rédige (ou régénère) la note d'un stock pick et l'enregistre dans sa fiche.
 * Une seule rédaction à la fois par pick (réservation abandonnée après 6 min). L'ancienne version est gardée dans `prev`.
 * Sans IA, la trame tirée des comptes n'est écrite que si le pick n'a encore aucune note.
 */
export async function generateReport(callId: string, note?: string): Promise<"ok" | "busy" | "error" | "skipped"> {
  await ensureReports();
  const db = await getDb();
  const [c] = await db.select().from(schema.calls).where(eq(schema.calls.id, callId));
  if (!c) return "error";
  const old = await getReport(callId);
  if (old?.status === "pending" && old.startedAt && Date.now() - old.startedAt.getTime() < PENDING_MS) return "busy";
  const useAi = aiEnabled();
  if (!useAi && old?.body) return "skipped";
  const now = new Date();
  await db.insert(pickReports).values({ callId, status: "pending", startedAt: now })
    .onConflictDoUpdate({ target: pickReports.callId, set: { status: "pending", startedAt: now, error: null } });
  const horizon = c.horizon ?? "12 à 24 mois";
  try {
    const d = await dossier(c.symbol);
    // La note parle en dollars ; l'objectif enregistré reste dans la devise de cotation.
    const aim = c.targetPrice && c.targetPrice * d.rate;
    let out = useAi ? await writeWithAi(c.symbol, d, aim, horizon, note).catch((e) => { console.error(`Note IA ${c.symbol} :`, e instanceof Error ? e.message : e); return e instanceof Error ? e : new Error(String(e)); }) : factualReport(c.symbol, d, aim, horizon);
    let failed: string | null = null;
    if (out instanceof Error) {
      failed = out.message;
      // Échec de l'IA : on garde l'ancienne note, sinon on écrit la trame tirée des comptes.
      if (old?.body) { await db.update(pickReports).set({ status: "error", error: failed }).where(eq(pickReports.callId, callId)); return "error"; }
      out = factualReport(c.symbol, d, aim, horizon);
    }
    const proposed = out.proposed && out.proposed / d.rate;
    const target = c.targetPrice ?? proposed;
    await db.update(pickReports).set({
      body: out.body, prev: old?.body ?? null, status: failed ? "error" : "ok", error: failed, basis: await latestBasis(c.symbol),
      sources: out.sources, ai: useAi && !failed ? "true" : "false", generatedAt: new Date(), editedAt: null,
    }).where(eq(pickReports.callId, callId));
    await db.update(schema.calls).set({
      title: reportTitle(c.symbol, target, c.currency), thesis: introOf(out.body) || c.thesis,
      ...(c.targetPrice == null && proposed ? { targetPrice: proposed } : {}),
      ...(useAi && !failed ? { aiAt: new Date() } : {}),
    }).where(eq(schema.calls.id, callId));
    return failed ? "error" : "ok";
  } catch (e) {
    await db.update(pickReports).set({ status: "error", error: e instanceof Error ? e.message : String(e) }).where(eq(pickReports.callId, callId));
    return "error";
  }
}

/** Modification à la main par le conseiller. */
export async function saveReport(callId: string, body: string) {
  await ensureReports();
  const db = await getDb();
  const old = await getReport(callId);
  const clean = body.replace(/\r\n/g, "\n").trim().slice(0, 60_000);
  await db.insert(pickReports).values({ callId, body: clean, status: "ok", editedAt: new Date(), ai: old?.ai ?? "false" })
    .onConflictDoUpdate({ target: pickReports.callId, set: { body: clean, prev: old?.body !== clean ? old?.body ?? null : old?.prev ?? null, editedAt: new Date(), status: "ok", error: null } });
  const intro = introOf(clean);
  if (intro) await db.update(schema.calls).set({ thesis: intro }).where(eq(schema.calls.id, callId));
}

/** Revient à la version précédente (après une régénération ou une modification). */
export async function restoreReport(callId: string) {
  await ensureReports();
  const old = await getReport(callId);
  if (!old?.prev) return;
  await (await getDb()).update(pickReports).set({ body: old.prev, prev: old.body, editedAt: new Date() }).where(eq(pickReports.callId, callId));
}

/** Picks encore sans note, du plus récent au plus ancien (hors anciens picks importés). */
export async function picksWithoutReport(limit = 1) {
  await ensureReports();
  const db = await getDb();
  const r = await db.execute(sql`SELECT c.id FROM calls c LEFT JOIN pick_reports r ON r.call_id = c.id
    WHERE r.call_id IS NULL AND c.source <> 'legacy' AND c.status = 'open' ORDER BY c.created_at DESC LIMIT ${limit}`);
  return (r.rows as { id: string }[]).map((x) => x.id);
}
