import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { euro } from "@/lib/offers";
import { asPeriod, baseUrl, findOffer, subscribed } from "@/lib/billing";
import { WhopPay } from "@/components/WhopPay";

export const metadata = { title: "Paiement" };

/** Paiement Whop intégré : récapitulatif de la formule + formulaire de carte, sans quitter MarketKap. */
export default async function Payer({ searchParams }: { searchParams: Promise<{ ch?: string; offre?: string; periode?: string }> }) {
  const q = await searchParams;
  const o = findOffer(q.offre);
  if (!o || !q.ch?.startsWith("ch_")) redirect("/abonnement");
  const user = await getUser();
  if (!user) redirect(`/inscription?offre=${o.id}`);
  if (subscribed(user)) redirect("/abonnement");
  const period = asPeriod(q.periode);
  const price = period === "annuel" ? `${euro(o.yearly)} / an` : `${euro(o.monthly)} / mois`;
  return (
    <div className="pay">
      <Link className="pay-back" href={`/abonnement/choix?offre=${o.id}&periode=${period}`}>‹ Retour</Link>
      <div className="pay-sum">
        <span className="mute sm">Ta formule</span>
        <b>MarketKap {o.name} · {period === "annuel" ? "Annuel" : "Mensuel"}</b>
        <span className="pay-price">{price}</span>
        <span className="mute sm">Sans engagement, résiliable à tout moment depuis tes paramètres.</span>
      </div>
      <div className="pay-box">
        <WhopPay ch={q.ch} email={user.email} returnUrl={`${await baseUrl()}/abonnement/merci?whop=1`} />
      </div>
      <p className="mute sm pay-foot">Paiement sécurisé par Whop. Tes données de carte ne passent jamais par MarketKap.</p>
    </div>
  );
}
