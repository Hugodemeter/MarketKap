import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { billingEnabled, payProvider, subscribed } from "@/lib/billing";
import { OFFERS, PREMIUM, euro } from "@/lib/offers";
import { frDate } from "@/lib/programme";
import { isAdvisor } from "@/lib/roles";
import { Pricing } from "@/components/landing/Pricing";

export const metadata = { title: "Premium" };

type P = { searchParams: Promise<{ annule?: string; indispo?: string; erreur?: string }> };

export default async function Abonnement({ searchParams }: P) {
  const user = await getUser();
  if (!user) redirect("/inscription?offre=premium");
  const q = await searchParams;
  const paid = subscribed(user);
  const mine = OFFERS.find((o) => o.id === user.plan) ?? PREMIUM;
  const yearly = user.planPeriod === "annuel";
  return (
    <div className="sub-page lh">
      <header className="sub-hd">
        <h1>{paid ? <>Tu es <em>{mine.name}</em></> : <>Passe <em>Premium</em> ou <em>VIP</em></>}</h1>
        <p className="mute">{paid && user.subStatus === "trialing" && user.currentPeriodEnd
          ? `Offert jusqu'au ${frDate(user.currentPeriodEnd)}, puis ${yearly ? `${euro(mine.yearly)} par an` : `${euro(mine.monthly)} par mois`}. Résiliable avant cette date sans rien payer.`
          : paid
          ? `${yearly ? `${euro(mine.yearly)} par an` : `${euro(mine.monthly)} par mois`}${user.currentPeriodEnd ? `. Prochain prélèvement le ${user.currentPeriodEnd.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : ""}.`
          : `Ton compte gratuit reste ouvert. Premium dès ${euro(PREMIUM.monthly)} par mois (environ ${euro(PREMIUM.daily)} par jour), ou ${euro(PREMIUM.yearly)} par an. Sans engagement.`}</p>
        {paid && <div className="sub-act"><Link className="pill-btn dark" href="/tableau-de-bord">Ouvrir l&apos;app</Link><a className="pill-btn" href="/abonnement/portail">Gérer mon abonnement</a></div>}
      </header>
      {q.annule && <p className="sub-msg">Paiement annulé : aucun montant n&apos;a été prélevé.</p>}
      {q.erreur && <p className="sub-msg err">Le paiement n&apos;a pas pu démarrer. Réessaie dans un instant.</p>}
      {q.indispo && !paid && <p className="sub-msg err" role="alert">Le paiement n&apos;est pas encore activé sur MarketKap : aucun montant n&apos;a été prélevé. Réessaie un peu plus tard.{isAdvisor(user) && <><br /><b>Conseiller :</b> ajoute STRIPE_SECRET_KEY dans Vercel (Settings, Environment Variables) puis redéploie.</>}</p>}
      {!q.indispo && !billingEnabled() && !paid && <p className="sub-msg">Le paiement en ligne ouvre très bientôt.</p>}
      {!paid && <div className="lh-pr sub-pr"><Pricing to="paiement" current={user.plan} /></div>}
      <p className="sm mute sub-foot">Paiement sécurisé par {payProvider()}. Résiliable à tout moment depuis tes paramètres.</p>
    </div>
  );
}
