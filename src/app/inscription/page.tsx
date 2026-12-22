import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { findOffer } from "@/lib/billing";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Créer un compte" };

/** Inscription. Une offre choisie sur l'accueil est seulement rappelée : mensuel ou annuel se choisit ensuite, au paiement. */
export default async function Page({ searchParams }: { searchParams: Promise<{ offre?: string; periode?: string }> }) {
  const q = await searchParams;
  const o = findOffer(q.offre);
  const pre = q.periode === "annuel" ? "&periode=annuel" : "";
  if (await getUser()) redirect(o ? `/abonnement/choix?offre=${o.id}${pre}` : "/tableau-de-bord");
  return <section className="au-pg"><AuthForm mode="signup" plan={o ? { id: o.id, name: o.name, period: q.periode === "annuel" ? "annuel" : undefined } : undefined} /></section>;
}
