import { redirect } from "next/navigation";
import { LUKE_HIDDEN } from "@/lib/features";
import { requireMember, isVip } from "@/lib/billing";
import { lukeEnabled, lukeUsage } from "@/lib/luke";
import { LukeChat } from "@/components/LukeChat";
import { PremiumLock } from "@/components/PremiumLock";

export const metadata = { title: "Ask Luke" };
export const dynamic = "force-dynamic";

/** Ask Luke : l'assistant IA nourri par la méthode Scale Investor, pour les membres VIP. */
export default async function AskLuke() {
  if (LUKE_HIDDEN) redirect("/tableau-de-bord");
  const user = await requireMember();
  const vip = isVip(user);
  const usage = vip && lukeEnabled() ? await lukeUsage(user) : null;
  return (
    <div className="wrap lk-wrap">
      <div className="pagehd"><div><h1>Ask Luke</h1><p className="mute">L&apos;assistant IA de Scale Investor, formé à notre méthode. Il connaît ton portefeuille et nos stock picks.</p></div></div>
      {!vip ? <PremiumLock vip title="Ask Luke est réservé aux membres VIP" text="Pose tes questions sur ton portefeuille et la méthode Scale Investor, 24 h/24." />
        : !usage ? <div className="panel lk-soon"><h2 style={{ margin: 0 }}>Ask Luke arrive bientôt</h2><p className="mute" style={{ margin: "6px 0 0" }}>Il sera disponible ici dès son activation, inclus dans ton offre VIP.</p></div>
        : <LukeChat left={usage.left} limit={usage.limit} />}
    </div>
  );
}
