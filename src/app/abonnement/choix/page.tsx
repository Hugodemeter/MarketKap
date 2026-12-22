import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { asPeriod, baseUrl, findOffer, subscribed, welcomeEligible } from "@/lib/billing";
import { PREMIUM, VIP, WELCOME, euro, welcomePrice, type Offer } from "@/lib/offers";
import { whopEnabled, whopWelcomePromo } from "@/lib/whop";
import { PeriodChoice } from "@/components/PeriodChoice";
import { Tunnel, type TunnelOption } from "@/components/Tunnel";
import { TunnelTop } from "@/components/TunnelTop";

export const metadata = { title: "Tes options" };

const perks = (o: Offer) => o.perks.filter((p) => !p.startsWith("Tout ce qu"));

function annual(o: Offer, badge?: string): TunnelOption {
  const full = o.monthly * 12;
  const pct = Math.round((1 - o.yearly / full) * 100);
  return {
    key: `${o.id}_annuel`, offer: o.id, period: "annuel", name: `${o.name} Annuel`, title: `${o.name} Annuel`,
    sub: `soit ${euro(+(o.yearly / 12).toFixed(2))} par mois, ${euro(Math.round(full - o.yearly))} économisés sur l'année`,
    price: euro(o.yearly), suffix: " /an", amount: euro(o.yearly), old: euro(Math.round(full * 100) / 100), save: pct > 0 ? `−${pct} %` : undefined,
    badge, perks: [`Tout ${o.name}, pendant 12 mois`, ...perks(o).slice(0, 2), "Prix bloqué un an"],
  };
}
const monthly = (o: Offer, title: string, sub: string): TunnelOption => ({
  key: `${o.id}_mensuel`, offer: o.id, period: "mensuel", name: `${o.name} Mensuel`, title, sub, price: euro(o.monthly), suffix: " /mois", amount: euro(o.monthly),
});

/** Offre de bienvenue : premier mois remisé par le code promo Whop, puis plein tarif. */
const welcomeMonthly = (): TunnelOption => {
  const first = euro(welcomePrice(PREMIUM));
  return {
    ...monthly(PREMIUM, `Premium mensuel, -${WELCOME.percent} % offerts`, `Puis ${euro(PREMIUM.monthly)} par mois dès le 2e mois`),
    price: first, suffix: " aujourd'hui", amount: first, old: euro(PREMIUM.monthly), promo: WELCOME.code,
    then: `Puis ${euro(PREMIUM.monthly)} par mois à partir du 2e mois, sans engagement.`,
  };
};

/** Étape « Options et paiement » du tunnel : l'annuel est présélectionné, le compte se crée après le paiement. */
export default async function Choix({ searchParams }: { searchParams: Promise<{ offre?: string; periode?: string }> }) {
  const q = await searchParams;
  const o = findOffer(q.offre);
  if (!o) redirect("/#offres");
  const user = await getUser();
  if (user && subscribed(user)) redirect("/abonnement");

  if (!whopEnabled()) {
    // Ancien parcours Stripe : compte d'abord, puis mensuel / annuel.
    if (!user) redirect(`/inscription?offre=${o.id}`);
    const welcome = o.id === "premium" && welcomeEligible(user);
    return (
      <div className="cho">
        <h1>Passer {o.name}</h1>
        <p className="mute">Choisis ta facturation. Sans engagement, résiliable en un clic depuis tes paramètres.</p>
        <PeriodChoice offer={{ id: o.id, name: o.name, monthly: o.monthly, yearly: o.yearly }} welcome={welcome} initial={asPeriod(q.periode)} />
      </div>
    );
  }

  const welcome = o.id === "premium" && !!user && welcomeEligible(user);
  const promo = welcome ? await whopWelcomePromo() : "absent";
  const plain = monthly(PREMIUM, "Rester sur Premium mensuel", "Ta formule de départ");
  const options: TunnelOption[] = o.id === "vip"
    ? [annual(VIP, "Meilleure offre"), monthly(VIP, "VIP mensuel", "Ta formule de départ")]
    : [annual(PREMIUM, "Meilleure offre"), monthly(VIP, "Passer VIP", "Premium + assistant IA et suivi personnalisé"), promo === "ok" ? welcomeMonthly() : promo === "inconnu" ? { ...plain, promo: WELCOME.code } : plain];
  const summary = { premium: perks(PREMIUM).slice(0, 4), vip: perks(VIP).slice(0, 4) };
  const vipOf = { premium_mensuel: "vip_mensuel", premium_annuel: "vip_annuel" };
  // Un VIP annuel doit exister dans la liste pour l'interrupteur « Ajouter VIP » depuis l'annuel.
  if (o.id === "premium") options.push({ ...annual(VIP), key: "vip_annuel", title: "VIP Annuel", sub: `${euro(VIP.yearly)} par an`, badge: undefined, hidden: true });

  return (
    <div className="tn">
      <TunnelTop step={2} />
      <div className="tn-page">
        <div className="tn-head"><h1>Tes options</h1><span className="mute sm">Sans engagement · résiliable en un clic</span></div>
        <Tunnel options={options} initial={q.periode === "mensuel" ? `${o.id}_mensuel` : `${o.id}_annuel`} summary={summary} vipOf={vipOf} email={user?.email} returnUrl={`${await baseUrl()}/abonnement/compte`} change="/#offres" know={
        <div className="tn-know">
          <b>Bon à savoir</b>
          <p>✓ Accès immédiat : {user ? "ton abonnement s'active sur ton compte dès le paiement." : "tu crées ton mot de passe juste après le paiement."}</p>
          <p>✓ Résiliation en un clic depuis tes paramètres.</p>
          <p>✓ Paiement sécurisé : tes données de carte ne passent jamais par MarketKap.</p>
          {!user && <p className="sm mute">Déjà un compte ? <Link href={`/connexion`}>Se connecter</Link></p>}
        </div>
        } />
      </div>
    </div>
  );
}
