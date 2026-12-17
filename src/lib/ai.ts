import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { market } from "@/lib/market";
import { evaluate, STRATEGY } from "@/lib/strategy";

/** Texte rédigé par l'IA pour l'onglet « Notre analyse ». */
export const AiAnalysis = z.object({
  title: z.string().describe("Titre accrocheur et factuel, 70 caractères maximum, sans recommandation d'achat."),
  thesis: z.string().describe("Thèse d'investissement en 2 à 4 paragraphes séparés par des sauts de ligne."),
  opinion: z.string().describe("Ce qu'on en pense : lecture critique, valorisation, ce qu'on surveillera. 1 à 3 paragraphes."),
  opportunities: z.array(z.string()).describe("3 à 5 opportunités, une phrase chacune, chiffrées quand c'est possible."),
  risks: z.array(z.string()).describe("3 à 5 risques, une phrase chacune, chiffrés quand c'est possible."),
});
export type AiAnalysis = z.infer<typeof AiAnalysis>;

export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;

const SYSTEM = `Tu es l'analyste financier de Scale Investor, qui publie des « stock picks » pour des investisseurs particuliers francophones.
Méthode Scale Investor : des mid-caps pure players sur des niches en forte croissance (marché mère → niche en croissance de plus de 10-20 % par an → pure player).
Critères chiffrés : ${STRATEGY.criteria.map((c) => c.label).join(" ; ")}.
Portefeuille de 8 à 10 lignes, une par secteur. On vend selon T.O.B.O. : Thèse cassée, Opportunité meilleure ailleurs, Besoin de cash, Objectif atteint.

Rédige une analyse approfondie, dans l'esprit d'un article de recherche indépendante, à partir UNIQUEMENT des données fournies :
- appuie chaque affirmation sur un chiffre des données (croissance, marges, free cash flow, dilution, bilan, valorisation, trimestres récents) et cite la période ;
- analyse la tendance (accélération ou ralentissement, saisonnalité des trimestres, qualité de la croissance, conversion en cash) ;
- confronte l'entreprise à chaque critère de la méthode, sans complaisance : dis clairement quand un critère n'est pas rempli ;
- n'invente aucun fait absent des données (produits, clients, part de marché, actualité) ; si une information manque, dis ce qu'il faudrait vérifier ;
- reste pédagogique : ni conseil personnalisé, ni « achetez » ou « vendez », ni prix cible chiffré (le conseiller fixe lui-même l'objectif) ;
- écris en français, ton clair et direct, phrases courtes, chiffres au format français (12,5 %, 3,2 Md$).`;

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

/**
 * Rédige titre, thèse, avis, opportunités et risques avec Claude, à partir des comptes et du cours.
 * Renvoie null sans clé ANTHROPIC_API_KEY, en cas d'erreur ou de refus : l'appelant garde alors le texte tiré des données.
 */
export async function writeAnalysis(symbol: string, note?: string): Promise<AiAnalysis | null> {
  if (!aiEnabled()) return null;
  const data = await dataFor(symbol);
  if (!data) return null;
  try {
    const client = new Anthropic();
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high", format: betaZodOutputFormat(AiAnalysis) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: `Données de l'entreprise (JSON, montants dans la devise indiquée) :\n${JSON.stringify(data)}\n\n${note ? `Note du conseiller à prendre en compte : ${note}\n\n` : ""}Rédige l'analyse.`,
      }],
    }, { timeout: 240_000 });
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    return res.parsed_output;
  } catch (e) {
    console.error("Analyse IA indisponible :", e instanceof Error ? e.message : e);
    return null;
  }
}
