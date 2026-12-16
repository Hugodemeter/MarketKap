import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { asPeriod, findOffer } from "@/lib/billing";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Créer un compte" };

export default async function Page({ searchParams }: { searchParams: Promise<{ offre?: string; periode?: string }> }) {
  const q = await searchParams;
  const o = findOffer(q.offre);
  const period = asPeriod(q.periode);
  if (await getUser()) redirect(o ? `/abonnement/paiement?offre=${o.id}&periode=${period}` : "/tableau-de-bord");
  const plan = o && { id: o.id, name: o.name, period, price: period === "annuel" ? `${o.yearly} € / an` : `${o.monthly} € / mois` };
  return <section><AuthForm mode="signup" plan={plan || undefined} /></section>;
}
