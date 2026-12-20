import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { billingEnabled, payProvider, subscribed, syncCheckout } from "@/lib/billing";

export const metadata = { title: "Bienvenue" };

export default async function Merci({ searchParams }: { searchParams: Promise<{ session_id?: string; whop?: string }> }) {
  const user = await requireUser();
  const { session_id, whop } = await searchParams;
  if (whop) {
    // Whop confirme le paiement par webhook, en général en quelques secondes.
    const ok = subscribed(user);
    return (
      <section className="panel sub-done">
        <span className="sub-ok">{ok ? "✓" : "…"}</span>
        <h1>{ok ? "Bienvenue chez MarketKap !" : "Paiement en cours de validation"}</h1>
        <p className="mute">{ok ? "Ton abonnement est actif. Tu as maintenant accès à toute l'application." : "Whop confirme ton paiement. Recharge cette page dans quelques secondes."}</p>
        <Link className="pill-btn dark" href={ok ? "/tableau-de-bord" : "/abonnement/merci?whop=1"}>{ok ? "Ouvrir mon tableau de bord" : "Recharger"}</Link>
      </section>
    );
  }
  if (!session_id || !billingEnabled()) redirect("/abonnement");
  const ok = await syncCheckout(session_id, user.id).catch(() => false);
  return (
    <section className="panel sub-done">
      <span className="sub-ok">{ok ? "✓" : "…"}</span>
      <h1>{ok ? "Bienvenue chez MarketKap !" : "Paiement en cours de validation"}</h1>
      <p className="mute">{ok
        ? "Ton abonnement est actif. Tu as maintenant accès à toute l'application."
        : `${payProvider()} confirme ton paiement. Recharge cette page dans quelques secondes.`}</p>
      <Link className="pill-btn dark" href={ok ? "/tableau-de-bord" : `/abonnement/merci?session_id=${session_id}`}>{ok ? "Ouvrir mon tableau de bord" : "Recharger"}</Link>
    </section>
  );
}
