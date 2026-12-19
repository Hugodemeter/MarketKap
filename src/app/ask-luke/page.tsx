import { requireMember, isPremium } from "@/lib/billing";
import { lukeEnabled, lukeUsage } from "@/lib/luke";
import { LukeChat } from "@/components/LukeChat";
import { PremiumLock } from "@/components/PremiumLock";

export const metadata = { title: "Ask Luke" };
export const dynamic = "force-dynamic";

/** Ask Luke : l'assistant IA nourri par la méthode Scale Investor, pour les membres Premium et VIP. */
export default async function AskLuke() {
  const user = await requireMember();
  const premium = isPremium(user);
  const usage = premium && lukeEnabled() ? await lukeUsage(user) : null;
  return (
    <div className="wrap lk-wrap">
      <div className="pagehd"><div><h1>Ask Luke</h1><p className="mute">L&apos;assistant IA de Scale Investor, formé à notre méthode. Il connaît ton portefeuille et nos stock picks.</p></div></div>
      {!premium ? <PremiumLock title="Ask Luke est réservé aux membres Premium et VIP" text="Pose tes questions sur ton portefeuille et la méthode Scale Investor, 24 h/24." />
        : !usage ? <div className="panel"><p style={{ margin: 0 }}>Luke arrive très bientôt. Il sera disponible ici dès son activation.</p></div>
        : <LukeChat left={usage.left} limit={usage.limit} />}
    </div>
  );
}
