import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { isPremium, welcomeEligible } from "@/lib/billing";
import { PREMIUM, WELCOME, euro, welcomePrice } from "@/lib/offers";

export const metadata = { title: "Bienvenue" };

/** Juste après l'inscription : offre de bienvenue (-50 % sur le 1er mois de Premium), ou on continue en gratuit. */
export default async function Bienvenue() {
  const user = await getUser();
  if (!user) redirect("/inscription");
  if (isPremium(user) || !welcomeEligible(user)) redirect("/tableau-de-bord");
  const first = user.name.trim().split(/\s+/)[0];
  // Seules les fonctions Premium déjà disponibles dans l'app sont mises en avant ici.
  const perks = [PREMIUM.perks[1], PREMIUM.perks[2], PREMIUM.perks[3], PREMIUM.perks[10]];
  return (
    <div className="wel">
      <Link className="wel-skip" href="/tableau-de-bord">Continuer avec l&apos;offre gratuite →</Link>
      <div className="wel-card">
        <span className="wel-tag">Offre de bienvenue · nouveaux inscrits</span>
        <h1>Bienvenue {first} ! Passe Premium à <em>-{WELCOME.percent} %</em> le premier mois.</h1>
        <div className="wel-price">
          <b>{euro(welcomePrice(PREMIUM))}</b><s>{euro(PREMIUM.monthly)}</s>
        </div>
        <p className="wel-bill">le 1er mois, puis {euro(PREMIUM.monthly)} facturés chaque mois. Sans engagement, résiliable en un clic.</p>
        <ul>{perks.map((p) => <li key={p}>{p}</li>)}</ul>
        <Link className="lh-btn dark wel-go" href="/abonnement/paiement?offre=premium&periode=mensuel">Profiter de -{WELCOME.percent} % · {euro(welcomePrice(PREMIUM))} le 1er mois</Link>
        <p className="sm mute wel-foot">Offre valable {WELCOME.days} jours après l&apos;inscription, une seule fois. Paiement sécurisé par Stripe.</p>
      </div>
    </div>
  );
}
