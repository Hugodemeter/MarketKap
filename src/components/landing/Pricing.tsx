import Link from "next/link";
import { FREE, PREMIUM, VIP, euro, type Offer } from "@/lib/offers";

/** Trois cartes : Gratuit, Premium (best seller) et VIP. `to` : « inscription » depuis l'accueil, « paiement » depuis l'app. */
export function Pricing({ to = "inscription", current }: { to?: "inscription" | "paiement"; current?: string | null }) {
  const href = (o: Offer, periode: "mensuel" | "annuel") => `${to === "paiement" ? "/abonnement/choix" : "/inscription"}?offre=${o.id}&periode=${periode}`;
  const perMonth = (o: Offer) => euro(+(o.yearly / 12).toFixed(2));
  const paid = (o: Offer, pop: boolean) => (
    <div className={`lh-tier${pop ? " pop" : ""}`} key={o.id}>
      <span className="lh-badge">{o.tag}</span>
      <span className="lh-k">{o.name.toUpperCase()}</span>
      <h3>{o.name}</h3>
      {o.daily
        ? <><div className="lh-price">{euro(o.daily)}<small> / jour</small></div><div className="lh-bill">soit {euro(o.monthly)} facturés chaque mois</div></>
        : <div className="lh-price">{euro(o.monthly)}<small> / mois</small></div>}
      <div className="lh-yr">
        Ou <Link href={href(o, "annuel")} className="lh-annual">{euro(o.yearly)}/an</Link> (soit {perMonth(o)}/mois avec paiement annuel).
      </div>
      <p className="lh-d">{o.desc}</p>
      <Link className={`lh-btn ${pop ? "lime" : "dark"}`} href={to === "paiement" ? `/abonnement/choix?offre=${o.id}` : `/inscription?offre=${o.id}`}>{current === o.id ? "Ta formule actuelle" : `Choisir ${o.name} · ${euro(o.monthly)}/mois`}</Link>
      <ul>{o.perks.map((p) => <li key={p}>{p}</li>)}</ul>
    </div>
  );
  return (
    <div className="lh-tiers">
      <div className="lh-tier">
        <span className="lh-k">FREE</span>
        <h3>{FREE.name}</h3>
        <div className="lh-price">0 €</div>
        <div className="lh-yr">Sans carte bancaire</div>
        <p className="lh-d">{FREE.desc}</p>
        {to === "inscription"
          ? <Link className="lh-btn ghost" href="/inscription">Créer mon compte</Link>
          : <Link className="lh-btn ghost" href="/tableau-de-bord">{current ? "Retour à l'app" : "Ta formule actuelle"}</Link>}
        <ul>{FREE.perks.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
      {paid(PREMIUM, true)}
      {paid(VIP, false)}
    </div>
  );
}
