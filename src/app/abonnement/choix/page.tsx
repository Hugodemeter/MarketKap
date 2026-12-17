import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { asPeriod, findOffer, subscribed, welcomeEligible } from "@/lib/billing";
import { PeriodChoice } from "@/components/PeriodChoice";

export const metadata = { title: "Paiement" };

/** Étape de paiement : le client, déjà inscrit, choisit mensuel ou annuel, puis part sur Stripe. */
export default async function Choix({ searchParams }: { searchParams: Promise<{ offre?: string; periode?: string }> }) {
  const q = await searchParams;
  const o = findOffer(q.offre);
  if (!o) redirect("/abonnement");
  const user = await getUser();
  if (!user) redirect(`/inscription?offre=${o.id}`);
  if (subscribed(user)) redirect("/abonnement");
  const welcome = o.id === "premium" && welcomeEligible(user);
  return (
    <div className="cho">
      <h1>Passer {o.name}</h1>
      <p className="mute">Choisis ta facturation. Sans engagement, résiliable en un clic depuis tes paramètres.</p>
      <PeriodChoice offer={{ id: o.id, name: o.name, monthly: o.monthly, yearly: o.yearly }} welcome={welcome} initial={asPeriod(q.periode)} />
    </div>
  );
}
