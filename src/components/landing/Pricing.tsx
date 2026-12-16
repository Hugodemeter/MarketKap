import Link from "next/link";
import { FREE, PREMIUM, euro } from "@/lib/offers";

/** Deux cartes : le compte gratuit et l'offre unique Premium (0,99 € par jour). */
/** `to` : « inscription » depuis l'accueil, « paiement » depuis l'app (compte déjà créé). */
export function Pricing({ to = "inscription", current }: { to?: "inscription" | "paiement"; current?: string | null }) {
  const premiumHref = to === "paiement" ? "/abonnement/paiement?offre=premium" : "/inscription?offre=premium";
  return (
    <div className="lh-tiers two">
      <div className="lh-tier">
        <h3>{FREE.name}</h3>
        <p className="lh-d">{FREE.desc}</p>
        <div className="lh-price">0 €<small> pour toujours</small></div>
        <div className="lh-yr">Sans carte bancaire</div>
        {to === "inscription"
          ? <Link className="lh-btn ghost" href="/inscription">Créer mon compte</Link>
          : <Link className="lh-btn ghost" href="/tableau-de-bord">{current ? "Retour à l'app" : "Ta formule actuelle"}</Link>}
        <ul>{FREE.perks.map((p) => <li key={p}>{p}</li>)}{PREMIUM.perks.map((p) => <li className="x" key={p}>{p}</li>)}</ul>
      </div>
      <div className="lh-tier pop">
        <span className="lh-badge">Tarif unique</span>
        <h3>{PREMIUM.name}</h3>
        <p className="lh-d">{PREMIUM.desc}</p>
        <div className="lh-price">{euro(PREMIUM.daily)}<small> / jour</small></div>
        <div className="lh-yr">Soit {euro(PREMIUM.monthly)} prélevés chaque mois, sans engagement</div>
        <Link className="lh-btn lime" href={premiumHref}>{current === PREMIUM.id ? "Ta formule actuelle" : "Passer Premium"}</Link>
        <div className="lh-inc">Tout le gratuit, plus :</div>
        <ul>{PREMIUM.perks.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    </div>
  );
}
