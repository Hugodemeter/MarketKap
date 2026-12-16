import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { billingEnabled, subscribed } from "@/lib/billing";
import { PREMIUM, euro } from "@/lib/offers";
import { isAdvisor } from "@/lib/roles";
import { Pricing } from "@/components/landing/Pricing";

export const metadata = { title: "Premium" };

type P = { searchParams: Promise<{ annule?: string; indispo?: string; erreur?: string }> };

export default async function Abonnement({ searchParams }: P) {
  const user = await getUser();
  if (!user) redirect("/inscription?offre=premium");
  const q = await searchParams;
  const paid = subscribed(user);
  return (
    <div className="sub-page lh">
      <header className="sub-hd">
        <h1>{paid ? <>Tu es <em>Premium</em></> : <>Passe <em>Premium</em></>}</h1>
        <p className="mute">{paid
          ? `${euro(PREMIUM.daily)} par jour, prélevés ${euro(PREMIUM.monthly)} chaque mois${user.currentPeriodEnd ? `. Prochain prélèvement le ${user.currentPeriodEnd.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : ""}.`
          : `Ton compte gratuit reste ouvert. Premium débloque le Top Pick de la semaine, nos calls en direct et le conseiller IA, pour ${euro(PREMIUM.daily)} par jour. Sans engagement.`}</p>
        {paid && <div className="sub-act"><Link className="pill-btn dark" href="/tableau-de-bord">Ouvrir l&apos;app</Link><a className="pill-btn" href="/abonnement/portail">Gérer mon abonnement</a></div>}
      </header>
      {q.annule && <p className="sub-msg">Paiement annulé : aucun montant n&apos;a été prélevé.</p>}
      {q.erreur && <p className="sub-msg err">Le paiement n&apos;a pas pu démarrer. Réessaie dans un instant.</p>}
      {q.indispo && !paid && <p className="sub-msg err" role="alert">Le paiement n&apos;est pas encore activé sur MarketKap : aucun montant n&apos;a été prélevé. Réessaie un peu plus tard.{isAdvisor(user) && <><br /><b>Conseiller :</b> ajoute STRIPE_SECRET_KEY dans Vercel (Settings, Environment Variables) puis redéploie.</>}</p>}
      {!q.indispo && !billingEnabled() && !paid && <p className="sub-msg">Le paiement en ligne ouvre très bientôt.</p>}
      {!paid && <div className="lh-pr sub-pr"><Pricing to="paiement" current={user.plan} /></div>}
      <p className="sm mute sub-foot">Paiement sécurisé par Stripe. Résiliable à tout moment depuis tes paramètres.</p>
    </div>
  );
}
