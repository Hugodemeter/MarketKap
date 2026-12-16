import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { billingEnabled, findOffer, hasAccess } from "@/lib/billing";
import { Pricing } from "@/components/landing/Pricing";

export const metadata = { title: "Abonnement" };

type P = { searchParams: Promise<{ annule?: string; indispo?: string; erreur?: string }> };

export default async function Abonnement({ searchParams }: P) {
  const user = await getUser();
  if (!user) redirect("/inscription");
  const q = await searchParams;
  const offer = findOffer(user.plan);
  const member = hasAccess(user);
  return (
    <div className="sub-page lh">
      <header className="sub-hd">
        <h1>{member && offer ? <>Ta formule : <em>{offer.name}</em></> : <>Choisis ta <em>formule</em></>}</h1>
        <p className="mute">{member && offer
          ? `Abonnement ${user.planPeriod ?? ""}${user.currentPeriodEnd ? `, renouvelé le ${user.currentPeriodEnd.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : ""}.`
          : "Ton compte est créé. Choisis une formule pour accéder à l'application. Sans engagement, résiliable en 1 clic."}</p>
        {member && offer && <div className="sub-act"><Link className="pill-btn dark" href="/tableau-de-bord">Ouvrir l&apos;app</Link><a className="pill-btn" href="/abonnement/portail">Gérer mon abonnement</a></div>}
      </header>
      {q.annule && <p className="sub-msg">Paiement annulé : aucun montant n&apos;a été prélevé.</p>}
      {q.erreur && <p className="sub-msg err">Le paiement n&apos;a pas pu démarrer. Réessaie dans un instant.</p>}
      {(q.indispo || !billingEnabled()) && <p className="sub-msg">Le paiement en ligne sera ouvert très bientôt. En attendant, l&apos;accès à l&apos;application reste libre.</p>}
      {!(member && offer) && <div className="lh-pr sub-pr"><Pricing to="paiement" current={user.plan} /></div>}
      <p className="sm mute sub-foot">Paiement sécurisé par Stripe. Tu peux changer de formule ou résilier à tout moment depuis tes paramètres.</p>
    </div>
  );
}
