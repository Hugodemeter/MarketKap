import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { asPeriod, findOffer } from "@/lib/billing";
import { welcomePrice } from "@/lib/offers";
import { euro } from "@/lib/offers";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Créer un compte" };

export default async function Page({ searchParams }: { searchParams: Promise<{ offre?: string; periode?: string }> }) {
  const q = await searchParams;
  const o = findOffer(q.offre);
  const period = asPeriod(q.periode);
  if (await getUser()) redirect(o ? `/abonnement/paiement?offre=${o.id}&periode=${period}` : "/tableau-de-bord");
  const plan = o && {
    id: o.id, name: o.name, period,
    prices: {
      // Nouveaux inscrits : -50 % sur le premier mois de Premium mensuel.
      mensuel: o.id === "premium" ? `${euro(welcomePrice(o))} le 1er mois, puis ${euro(o.monthly)} par mois` : `${euro(o.monthly)} par mois`,
      annuel: `${euro(o.yearly)} par an, soit ${euro(+(o.yearly / 12).toFixed(2))} par mois`,
    },
  };
  return <section><AuthForm mode="signup" plan={plan || undefined} /></section>;
}
