import Link from "next/link";
import { FREE, PREMIUM, VIP, HOME_OFFERS, euro, type Offer } from "@/lib/offers";

/** Trois cartes : Gratuit, Premium (best seller) et VIP. Les offres payantes ouvrent le tunnel /abonnement/choix (le compte se crée après le paiement). */
export function Pricing({ to = "inscription", current }: { to?: "inscription" | "paiement"; current?: string | null }) {
  const href = (o: Offer, periode: "mensuel" | "annuel") => `/abonnement/choix?offre=${o.id}&periode=${periode}`;
  const home = to === "inscription";
  const txt = (o: Offer) => (home ? HOME_OFFERS[o.id] : { title: o.name, desc: o.desc, perks: o.perks });
  const perMonth = (o: Offer) => euro(+(o.yearly / 12).toFixed(2));
  const paid = (o: Offer, pop: boolean) => (
    <div className={`lh-tier ${pop ? "pop" : "vip"}`} key={o.id}>
      {pop && <span className="lh-badge">{o.tag}</span>}
      {home
        ? <><h3 className="lh-th">{o.name}</h3><p className="lh-tsub">{txt(o).title}</p></>
        : <><span className="lh-k">{o.name.toUpperCase()}</span><h3>{o.name}</h3></>}
      {o.daily
        ? <><div className="lh-price">{euro(o.daily)}<small> / jour</small></div><div className="lh-bill">soit {euro(o.monthly)} facturés chaque mois</div></>
        : <div className="lh-price">{euro(o.monthly)}<small> / mois</small></div>}
      <div className="lh-yr">
        Ou <Link href={href(o, "annuel")} className="lh-annual">{euro(o.yearly)}/an</Link> (soit {perMonth(o)}/mois avec paiement annuel).
      </div>
      <p className="lh-d">{txt(o).desc}</p>
      <Link className="lh-btn sr" href={`/abonnement/choix?offre=${o.id}`}>{current === o.id ? "Ta formule actuelle" : `Choisir ${o.name} · ${euro(o.monthly)}/mois`}<i className="sr-arr" aria-hidden>→</i></Link>
      <Perks id={`${to}-${o.id}`} perks={txt(o).perks} />
    </div>
  );
  return (
    <div className="lh-tiers">
      <div className="lh-tier">
        {home
          ? <><h3 className="lh-th">Free</h3><p className="lh-tsub">{HOME_OFFERS.free.title}</p></>
          : <><span className="lh-k">FREE</span><h3>{FREE.name}</h3></>}
        <div className="lh-price">0 €</div>
        <div className="lh-yr">Sans carte bancaire</div>
        <p className="lh-d">{home ? HOME_OFFERS.free.desc : FREE.desc}</p>
        {to === "inscription"
          ? <Link className="lh-btn sr out" href="/inscription">Créer mon compte<i className="sr-arr" aria-hidden>→</i></Link>
          : <Link className="lh-btn sr out" href="/tableau-de-bord">{current ? "Retour à l'app" : "Ta formule actuelle"}<i className="sr-arr" aria-hidden>→</i></Link>}
        <Perks id={`${to}-free`} perks={home ? HOME_OFFERS.free.perks : FREE.perks} />
      </div>
      {paid(PREMIUM, true)}
      {paid(VIP, false)}
    </div>
  );
}

/** Liste des avantages. Sur mobile, seuls les 5 premiers s'affichent, le reste s'ouvre avec « Voir tout » (sans JavaScript). */
function Perks({ id, perks }: { id: string; perks: readonly string[] }) {
  const more = perks.length > 5;
  return (
    <>
      {more && <input type="checkbox" id={`perks-${id}`} className="lh-more" />}
      <ul>{perks.map((p) => <li key={p}>{p}</li>)}</ul>
      {more && <label htmlFor={`perks-${id}`} className="lh-more-l"><span className="o">Voir les {perks.length} avantages</span><span className="c">Réduire</span></label>}
    </>
  );
}
