import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { aiEnabled, makeClient, model } from "@/lib/ai";

/**
 * « Pourquoi ça bouge » (pop-up Résumé de Mes positions) : 1 à 2 phrases concrètes par action, trouvées sur le web par Claude.
 * Pas de lien ni de source affichés (Hugo, 20/12). Une seule recherche par action et par jour, partagée par tous les membres
 * (gardée en base sous why:SYM:AAAA-MM-JJ:sens), pour limiter le coût. Sans clé Anthropic : null, la pop-up garde sa lecture chiffrée.
 */
export type WhyIn = { symbol: string; name: string; changePct: number; bench?: string };

const SYSTEM = `Tu expliques à un investisseur particulier francophone pourquoi une action bouge aujourd'hui.
Cherche sur le web les nouvelles du jour et de la veille (résultats, prévisions, annonce, contrat, rachat, dégradation ou relèvement d'analyste, régulation, mouvement du secteur, matières premières, taux…).
Réponds en 1 à 2 phrases, en français, concises et directes, avec la raison concrète et un chiffre si possible.
Interdits : liens, URL, noms de sites cités comme source, crochets de citation, conseil d'achat ou de vente, prévision de cours.
Si tu ne trouves aucune raison précise, dis en une phrase que le mouvement suit le marché ou le secteur, sans inventer.
Réponds uniquement par les phrases, sans titre ni préambule.`;

async function get(key: string) { const db = await getDb(); return (await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key)))[0]?.value ?? null; }
async function put(key: string, value: string) {
  const db = await getDb();
  await db.insert(schema.appSettings).values({ key, value }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value } });
}

/** Retire liens, URL et marques de citation éventuelles. */
export function clean(t: string) {
  return t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/\[\d+\]|【[^】]*】/g, "")
    .replace(/\s*\((?:source|sources?)\s*:[^)]*\)/gi, "").replace(/\s{2,}/g, " ").trim();
}

async function one(client: Anthropic, w: WhyIn, deadline: number): Promise<string | null> {
  const day = new Date().toISOString().slice(0, 10);
  const key = `why:${w.symbol}:${day}:${w.changePct >= 0 ? "u" : "d"}`;
  const hit = await get(key).catch(() => null);
  if (hit) return hit;
  const move = `${w.changePct >= 0 ? "monte" : "baisse"} de ${Math.abs(w.changePct * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  const ask = `${w.name} (ticker ${w.symbol.split(".")[0]}) ${move} aujourd'hui, ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}${w.bench ? ` (${w.bench})` : ""}. Pourquoi ?`;
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: ask }];
  let text = "";
  for (let i = 0; i < 3 && Date.now() < deadline - 5_000; i++) {
    const res = await client.messages.create(
      { model: model("research"), max_tokens: 1500, system: SYSTEM, messages, tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }], output_config: { effort: "low" } },
      { timeout: Math.max(5_000, deadline - Date.now()) },
    );
    if (res.stop_reason === "refusal") return null;
    text = res.content.filter((b) => b.type === "text").map((b) => (b as Anthropic.TextBlock).text).join("");
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content });
  }
  const out = clean(text);
  if (!out) return null;
  await put(key, out).catch(() => {});
  return out;
}

/** Explications par symbole (null si l'IA n'est pas branchée ou n'a rien trouvé à temps). */
export async function whyMoves(items: WhyIn[], budgetMs = 45_000): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!aiEnabled() || !items.length) return out;
  const client = await makeClient();
  const deadline = Date.now() + budgetMs;
  const res = await Promise.all(items.slice(0, 15).map((w) => one(client, w, deadline).catch((e) => { console.error("why", w.symbol, e instanceof Error ? e.message : e); return null; })));
  items.slice(0, 15).forEach((w, i) => { if (res[i]) out.set(w.symbol, res[i]!); });
  return out;
}
