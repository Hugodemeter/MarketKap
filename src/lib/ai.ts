import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getVercelOidcToken } from "@vercel/oidc";
import { z } from "zod";
import { market } from "@/lib/market";
import { evaluate, STRATEGY } from "@/lib/strategy";

/** Texte rédigé par l'IA pour l'onglet « Notre analyse ». */
export const AiAnalysis = z.object({
  conviction: z.enum(["forte", "moderee", "faible"]).describe("Niveau de conviction de Scale Investor sur le dossier."),
  verdict: z.string().describe("Notre conviction en une phrase tranchée et chiffrée (ex. : « Conviction forte : … »), 200 caractères maximum."),
  title: z.string().describe("Titre accrocheur qui porte la conviction, 70 caractères maximum."),
  thesis: z.string().describe("Thèse d'investissement en 3 à 5 paragraphes séparés par des sauts de ligne : le marché, la position de l'entreprise, les chiffres, ce que le marché sous-estime."),
  opinion: z.string().describe("Ce qu'on en pense : avis tranché, valorisation comparée, consensus des analystes et ce qu'en dit la presse, ce qu'on surveillera. 2 à 3 paragraphes."),
  opportunities: z.array(z.string()).describe("3 à 5 catalyseurs, une phrase chacune, chiffrés."),
  risks: z.array(z.string()).describe("3 à 5 risques, une phrase chacune, chiffrés."),
});
export type AiAnalysis = z.infer<typeof AiAnalysis>;

/**
 * Deux voies, sans rien changer au reste :
 * - ANTHROPIC_API_KEY présente : API Anthropic directe ;
 * - sinon AI_GATEWAY_ENABLED=1 (ou une clé AI_GATEWAY_API_KEY) : AI Gateway de Vercel, sans clé Anthropic (jeton OIDC).
 *   Le crédit offert par Vercel n'ouvre pas les modèles Claude : il faut du crédit acheté. Hugo a choisi de rester gratuit
 *   (2026-12-17) : désactivé par défaut, la conviction est alors calculée à partir des chiffres.
 */
export const aiEnabled = () => !!(process.env.ANTHROPIC_API_KEY || process.env.AI_GATEWAY_API_KEY || process.env.AI_GATEWAY_ENABLED === "1");
const viaGateway = () => !process.env.ANTHROPIC_API_KEY;
/** Rédaction : Sonnet 5.5 (2 $ / 10 $ par million de jetons). Recherche : Haiku 5.5, 20 fois moins cher, qui lit les pages web. */
/** Note de recherche des stock picks (src/lib/report.ts) : Opus 5.5, la qualité et la fiabilité priment. */
const MODELS = { write: ["claude-sonnet-5-5", "anthropic/claude-sonnet-5.5"], research: ["claude-haiku-5-5", "anthropic/claude-haiku-5.5"], report: ["claude-opus-5-5", "anthropic/claude-opus-5.5"] } as const;
export const model = (k: keyof typeof MODELS) => MODELS[k][viaGateway() ? 1 : 0];

export async function makeClient() {
  if (!viaGateway()) return new Anthropic();
  const apiKey = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken());
  return new Anthropic({ apiKey, baseURL: "https://ai-gateway.vercel.sh" });
}

/** Solde du crédit AI Gateway (diagnostic). */
export async function gatewayCredits(): Promise<unknown> {
  const key = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken());
  const r = await fetch("https://ai-gateway.vercel.sh/v1/credits", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
  return { status: r.status, body: await r.text() };
}

const SYSTEM = `Tu es l'analyste financier de Scale Investor, qui publie des « stock picks » pour des investisseurs particuliers francophones.
Méthode Scale Investor : des mid-caps pure players sur des niches en forte croissance (marché mère → niche en croissance de plus de 10-20 % par an → pure player).
Critères chiffrés : ${STRATEGY.criteria.map((c) => c.label).join(" ; ")}.

Rédige une analyse de conviction, dans l'esprit d'une note de recherche indépendante, à partir des comptes fournis ET des notes de recherche web :
- donne une conviction claire et assumée (forte, modérée ou faible) et défends-la : pourquoi maintenant, ce que le marché sous-estime ou surestime ;
- chaque argument s'appuie sur un chiffre (croissance, marges, free cash flow, bilan, valorisation, taille de marché, parts de marché, consensus) avec sa période ou sa source ;
- croise trois angles : les fondamentaux de l'entreprise, son marché et la dynamique du secteur, ses finances ; intègre ce que disent la presse financière et les analystes (CNBC, Bloomberg, Reuters, Seeking Alpha, Motley Fool, X…) en nommant la source ;
- n'écris jamais de formule creuse du type « X passe le filtre de la méthode » ou « coche les critères » : parle du business, des chiffres et de la thèse ;
- n'invente rien : un fait absent des comptes et des notes n'existe pas ; dis ce qui reste à vérifier ;
- conviction générale publiée, pas de conseil personnalisé (ne t'adresse pas à la situation du lecteur) ; pas de prix cible chiffré (le conseiller fixe lui-même l'objectif) ;
- français, ton direct et incisif, phrases courtes, chiffres au format français (12,5 %, 3,2 Md$).`;

const RESEARCH = `Tu prépares des notes de recherche pour un analyste actions. Cherche sur le web, en privilégiant les 12 derniers mois :
les derniers résultats et prévisions de l'entreprise, le consensus et les objectifs des analystes, ce qu'en disent CNBC, Bloomberg, Reuters, Seeking Alpha, Motley Fool, Barron's, Les Échos, Zonebourse et les investisseurs reconnus sur X ;
la taille et la croissance de son marché, ses concurrents et sa position, les catalyseurs à venir et les risques cités.
Rends des notes en français, en puces courtes, chacune avec un chiffre et sa date quand c'est possible, et le nom du média. Pas de conclusion.`;


async function dataFor(symbol: string) {
  const [[quote], profile, annual, quarter, news] = await Promise.all([
    market.quotes([symbol]).catch(() => []),
    market.profile(symbol).catch(() => null),
    market.financials(symbol, "annual").catch(() => []),
    market.financials(symbol, "quarter").catch(() => []),
    market.news(symbol).catch(() => []),
  ]);
  if (!quote) return null;
  const ev = evaluate(quote, profile, annual);
  return {
    entreprise: { symbole: symbol, nom: profile?.name ?? quote.name, secteur: profile?.sector, industrie: profile?.industry, pays: profile?.country, description: profile?.description?.slice(0, 1500) },
    cours: { prix: quote.price, devise: quote.currency, capitalisation: quote.marketCap, plusHaut52s: quote.yearHigh, plusBas52s: quote.yearLow },
    comptesAnnuels: annual.slice(-6),
    comptesTrimestriels: quarter.slice(-8),
    filtreMethode: ev && { criteresValides: ev.passed, indicateurs: ev.metrics },
    titresActualites: news.slice(0, 8).map((n) => `${n.date} · ${n.title}`),
  };
}

export type Source = { title: string; url: string };

/** Étape 1 : recherche web (presse financière, analystes, marché). Renvoie des notes et les sources citées. */
async function research(client: Anthropic, name: string, symbol: string): Promise<{ notes: string; sources: Source[] }> {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: `Entreprise : ${name} (${symbol.split(".")[0]}). Prépare les notes.` }];
  const sources = new Map<string, string>();
  let notes = "";
  let searchTool: Anthropic.WebSearchTool20260318 | Anthropic.WebSearchTool20250305 = { type: "web_search_20260318", name: "web_search", max_uses: 5 };
  const t0 = Date.now(), budget = 110_000; // la rédaction doit tenir dans les 5 minutes d'une fonction Vercel
  for (let i = 0; i < 4 && Date.now() - t0 < budget - 15_000; i++) {
    const res = await client.messages.create({
      model: model("research"), max_tokens: 8000, system: RESEARCH, messages,
      tools: [searchTool],
    }, { timeout: budget - (Date.now() - t0) }).catch(async (e) => {
      // Passerelle sans recherche dynamique : on retombe sur la recherche web de base.
      if (e instanceof Anthropic.APIError && e.status === 400 && searchTool.type !== "web_search_20250305") {
        searchTool = { type: "web_search_20250305", name: "web_search", max_uses: 5 };
        return client.messages.create({ model: model("research"), max_tokens: 8000, system: RESEARCH, messages, tools: [searchTool] }, { timeout: budget - (Date.now() - t0) });
      }
      throw e;
    });
    for (const b of res.content) {
      if (b.type === "text") {
        notes += b.text;
        for (const c of b.citations ?? []) if (c.type === "web_search_result_location" && c.url) sources.set(c.url, c.title ?? c.url);
      }
    }
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content });
  }
  return { notes: notes.trim(), sources: [...sources].slice(0, 10).map(([url, title]) => ({ url, title })) };
}

/**
 * Rédige la conviction, le titre, la thèse, l'avis, les catalyseurs et les risques avec Claude :
 * recherche web d'abord (presse, analystes, marché), puis rédaction structurée à partir des comptes et des notes.
 * Renvoie null hors Vercel sans clé, crédit IA épuisé (402), erreur ou refus : l'appelant garde alors le texte tiré des données.
 */
export async function writeAnalysis(symbol: string, note?: string): Promise<(AiAnalysis & { sources: Source[] }) | null> {
  if (!aiEnabled()) return null;
  const data = await dataFor(symbol);
  if (!data) return null;
  try {
    const client = await makeClient();
    const web = await research(client, data.entreprise.nom, symbol).catch((e) => { console.error("Recherche web indisponible :", e instanceof Error ? e.message : e); return { notes: "", sources: [] as Source[] }; });
    const res = await client.messages.parse({
      model: model("write"),
      max_tokens: 16000,
      output_config: { effort: "medium", format: zodOutputFormat(AiAnalysis) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: `Comptes et cours de l'entreprise (JSON, montants dans la devise indiquée) :\n${JSON.stringify(data)}\n\nNotes de recherche web :\n${web.notes || "(aucune note disponible : appuie-toi sur les comptes)"}\n\n${note ? `Note du conseiller à prendre en compte : ${note}\n\n` : ""}Rédige l'analyse.`,
      }],
    }, { timeout: 170_000 });
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    return { ...res.parsed_output, sources: web.sources };
  } catch (e) {
    console.error("Analyse IA indisponible :", e instanceof Error ? e.message : e);
    return null;
  }
}
