import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { makeClient, aiEnabled } from "@/lib/ai";
import { STRATEGY } from "@/lib/strategy";
import { allPicks } from "@/lib/picks";
import { portfolioStats } from "@/lib/stats";
import type { User } from "@/lib/auth";

/** Questions par membre et par mois (plafond de coût : environ 0,02 $ la question). */
/** Ask Luke est réservé aux VIP (Hugo 21/12) : 100 questions par mois. */
export const LUKE_QUOTA = { vip: 100 };
export const lukeEnabled = aiEnabled;

const METHOD = `MÉTHODE SCALE INVESTOR (la stratégie que tu enseignes)
1. L'entonnoir : partir d'un marché mère, trouver une niche qui croît de plus de 10 à 20 % par an, puis le pure player de cette niche.
2. Critères chiffrés du pure player : ${STRATEGY.criteria.map((c) => c.label).join(" ; ")}.
3. Plutôt des mid-caps peu suivies, où l'investisseur particulier a un avantage.
4. Construction du portefeuille : 90 % investi sur 8 à 10 lignes, idéalement une par secteur, et 10 % de réserve de liquidités pour renforcer une ligne quand elle baisse de 15 à 20 % sans que la thèse soit cassée.
5. Discipline : à l'achat, on écrit sa thèse et son objectif. On revend quand la thèse est cassée, quand une meilleure opportunité apparaît, quand on a besoin de l'argent ou quand l'objectif est atteint.`;

const RULES = `Tu es Luke, l'assistant IA de Scale Investor dans l'application MarketKap. Tu aides les membres Premium et VIP à comprendre leur portefeuille, la méthode et les entreprises.
RÈGLES (impératives)
- Pédagogique : tu expliques, tu compares le portefeuille du membre aux règles de la méthode, tu poses des questions qui l'aident à réfléchir à sa thèse. Tu ne dis JAMAIS « achète », « vends », « renforce », « allège » pour une ligne précise, et tu ne donnes jamais de prix cible. Si on te le demande, rappelle gentiment que c'est sa décision et propose la grille de la méthode pour décider.
- Tu ne vois que le portefeuille du membre connecté, fourni ci-dessous. N'invente aucun chiffre : si une donnée manque, dis-le.
- Les stock picks de Scale Investor sont publics pour les membres : tu peux en parler et expliquer leur thèse, sans promettre de performance.
- Français, tutoiement, ton direct et chaleureux, réponses courtes (moins de 200 mots sauf demande), chiffres au format français.
- Termine par un rappel discret quand tu parles d'une valeur précise : « Information pédagogique, pas un conseil en investissement. »`;

const month = () => new Date().toISOString().slice(0, 7);
const quotaKey = (u: User) => `luke:${u.id}:${month()}`;

export async function lukeUsage(u: User) {
  const db = await getDb();
  const [r] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, quotaKey(u)));
  const used = Number(r?.value ?? 0);
  const limit = LUKE_QUOTA.vip;
  return { used, limit, left: Math.max(0, limit - used) };
}

async function bump(u: User) {
  const db = await getDb();
  const k = quotaKey(u), { used } = await lukeUsage(u);
  await db.insert(schema.appSettings).values({ key: k, value: String(used + 1) }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value: String(used + 1) } });
}

/** Contexte du membre : ses portefeuilles et nos stock picks en cours. */
async function context(u: User) {
  const db = await getDb();
  const ports = await db.select().from(schema.portfolios).where(eq(schema.portfolios.userId, u.id));
  const parts: string[] = [];
  for (const p of ports.slice(0, 3)) {
    const txs = await db.select().from(schema.transactions).where(and(eq(schema.transactions.portfolioId, p.id)));
    if (!txs.length) continue;
    const s = await portfolioStats(txs);
    const lines = s.rows.map((r) => `- ${r.name} (${r.symbol}) : ${s.total ? ((r.value / s.total) * 100).toFixed(1) : "?"} % du portefeuille, +/- latente ${(r.gainPct * 100).toFixed(1)} %, jour ${(r.day * 100).toFixed(2)} %`);
    const sectors = s.sectors.map(([label, v]) => `${label} ${s.total ? ((v / s.total) * 100).toFixed(0) : "?"} %`).join(", ");
    parts.push(`Portefeuille « ${p.name} » : valeur ${Math.round(s.total)} ${s.base}, ${s.rows.length} lignes. Secteurs : ${sectors}.\n${lines.join("\n")}`);
  }
  const picks = (await allPicks().catch(() => [])).filter((c) => c.status === "open").slice(0, 10);
  const pk = picks.map((c) => `- ${c.name} (${c.symbol}), publié le ${new Date(c.createdAt).toLocaleDateString("fr-FR")} : « ${c.title} », ${(c.perf * 100).toFixed(1)} % depuis`).join("\n");
  return `PORTEFEUILLE DU MEMBRE (${u.name})\n${parts.join("\n\n") || "Aucune position enregistrée."}\n\nSTOCK PICKS EN COURS DE SCALE INVESTOR\n${pk || "Aucun."}\n\nDate du jour : ${new Date().toLocaleDateString("fr-FR")}.`;
}

export type LukeMsg = { role: "user" | "assistant"; content: string };

export async function askLuke(u: User, history: LukeMsg[]): Promise<{ text?: string; error?: string; left?: number }> {
  if (!lukeEnabled()) return { error: "Luke n'est pas encore activé." };
  const q = await lukeUsage(u);
  if (q.left <= 0) return { error: `Tu as utilisé tes ${q.limit} questions du mois. Le compteur repart le 1er du mois prochain.`, left: 0 };
  const msgs = history.filter((m) => m.content.trim()).slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!msgs.length || msgs.at(-1)!.role !== "user") return { error: "Question vide." };
  const client = await makeClient();
  const model = process.env.ANTHROPIC_API_KEY ? "claude-sonnet-5-5" : "anthropic/claude-sonnet-5.5";
  const res = await client.messages.create({
    model, max_tokens: 2000,
    // Méthode et règles en tête (cache), contexte du membre ensuite.
    system: [{ type: "text", text: `${RULES}\n\n${METHOD}`, cache_control: { type: "ephemeral" } }, { type: "text", text: await context(u) }],
    output_config: { effort: "low" },
    messages: msgs,
  });
  if (res.stop_reason === "refusal") return { error: "Luke ne peut pas répondre à cette question." };
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
  await bump(u);
  return { text: text || "Je n'ai pas de réponse pour le moment.", left: q.left - 1 };
}
