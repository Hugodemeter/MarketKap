import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { asPeriod, baseUrl, findOffer, subscribed, welcomeEligible } from "@/lib/billing";
import { PREMIUM, VIP, WELCOME, euro, welcomePrice, type Offer } from "@/lib/offers";
import { checkProgramme, normalizeCode, whopEnabled, whopPromoRefused, whopWelcomePromo } from "@/lib/whop";
import { frDate, monthsOf } from "@/lib/programme";
import { PeriodChoice } from "@/components/PeriodChoice";
import { Tunnel, type TunnelOption } from "@/components/Tunnel";
import { TunnelTop } from "@/components/TunnelTop";

export const metadata = { title: "Tes options" };

const perks = (o: Offer) => o.perks.filter((p) => !p.startsWith("Tout ce qu"));

const option = (o: Offer, period: "mensuel" | "annuel"): TunnelOption => {
  if (period === "mensuel") return { key: `${o.id}_mensuel`, offer: o.id, period, name: `${o.name} mensuel`, title: o.name, price: euro(o.monthly), suffix: "/mois", amount: euro(o.monthly), then: "Renouvelé chaque mois. Sans engagement, résiliable en un clic." };
  return {
    key: `${o.id}_annuel`, offer: o.id, period, name: `${o.name} annuel`, title: o.name,
    price: euro(+(o.yearly / 12).toFixed(2)), suffix: "/mois", amount: euro(o.yearly), old: euro(Math.round(o.monthly * 1200) / 100),
    then: `${euro(o.yearly)} en une fois pour 12 mois, au lieu de ${euro(Math.round(o.monthly * 1200) / 100)}.`,
  };
};

/** Offre de bienvenue : premier mois remisé par le code promo Whop, puis plein tarif. */
const welcomeMonthly = (): TunnelOption => {
  const first = euro(welcomePrice(PREMIUM));
  return {
    ...option(PREMIUM, "mensuel"), price: first, suffix: "le 1er mois", amount: first, old: euro(PREMIUM.monthly), promo: WELCOME.code, save: `-${WELCOME.percent} %`,
    then: `Puis ${euro(PREMIUM.monthly)} par mois à partir du 2e mois, sans engagement.`,
  };
};

/** Mois offerts par un code d'accès : essai Whop, puis plein tarif chaque mois. */
const freeMonths = (code: string, days: number): TunnelOption => {
  const first = frDate(new Date(Date.now() + days * 86400_000));
  return {
    ...option(PREMIUM, "mensuel"), name: `Premium, ${monthsOf(days)} mois offerts`, price: euro(0), suffix: "aujourd'hui", amount: euro(0), old: euro(PREMIUM.monthly), code, save: `${monthsOf(days)} mois offerts`,
    then: `Premier prélèvement le ${first} : ${euro(PREMIUM.monthly)}, puis ${euro(PREMIUM.monthly)} chaque mois. Ta carte est enregistrée aujourd'hui, sans être débitée. Tu peux résilier avant cette date sans rien payer.`,
  };
};
const CODE_MSG = {
  invalide: "Ce code n'est pas valable.",
  deja: "Tu as déjà profité de ce code.",
  indispo: "Ce code n'est pas encore actif. Réessaie un peu plus tard.",
};

/** Étape « Options et paiement » du tunnel : la formule cliquée est présélectionnée, le compte se crée après le paiement. */
export default async function Choix({ searchParams }: { searchParams: Promise<{ offre?: string; periode?: string; code?: string }> }) {
  const q = await searchParams;
  const code = normalizeCode(q.code);
  const o = findOffer(q.offre) ?? (code ? PREMIUM : undefined);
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

  const programme = code ? await checkProgramme(code, user?.id) : null;
  const free = programme && typeof programme !== "string" ? freeMonths(code, programme.days) : null;
  const welcome = !!user && welcomeEligible(user);
  // Tout autre code est un code promo Whop : appliqué par le formulaire de paiement, qui affiche le montant remisé.
  const typed = programme === "invalide" && !(welcome && code === WELCOME.code);
  const refused = typed && (await whopPromoRefused(code));
  const promoCode = typed && !refused ? code : null;
  const codeError = refused ? CODE_MSG.invalide : programme === "deja" || programme === "indispo" ? CODE_MSG[programme] : null;
  const promo = welcome && !promoCode ? await whopWelcomePromo() : "absent";
  const plain = option(PREMIUM, "mensuel");
  const monthly = promo === "ok" ? welcomeMonthly() : promo === "inconnu" ? { ...plain, promo: WELCOME.code } : plain;
  const options: TunnelOption[] = free ? [free]
    : [monthly, option(VIP, "mensuel"), option(PREMIUM, "annuel"), option(VIP, "annuel")].map((x) => (promoCode ? { ...x, promo: promoCode } : x));
  const summary = { premium: perks(PREMIUM).slice(0, 4), vip: ["Tout Premium", ...perks(VIP).slice(0, 3)] };

  return (
    <div className="tn">
      <TunnelTop step={2} />
      <div className="tn-page">
        <h1 className="tn-h1">Ton abonnement</h1>
        <Tunnel key={`${code}-${o.id}-${q.periode ?? ""}`} options={options} initial={free ? free.key : `${o.id}_${asPeriod(q.periode)}`} summary={summary} save={Math.round((1 - PREMIUM.yearly / (PREMIUM.monthly * 12)) * 100)}
          email={user?.email} returnUrl={`${await baseUrl()}/abonnement/compte`} code={code} codeError={codeError} promoCode={promoCode}
          know={
            <div className="tn-know">
              <p>✓ Accès immédiat : {user ? "ton abonnement s'active dès le paiement." : free ? "tu crées ton mot de passe juste après avoir enregistré ta carte." : "tu crées ton mot de passe juste après le paiement."}</p>
              <p>✓ Résiliation en un clic depuis tes paramètres.</p>
              <p>✓ Tes données de carte ne passent jamais par MarketKap.</p>
              {!user && <p className="sm mute">Déjà un compte ? <Link href="/connexion">Se connecter</Link></p>}
            </div>
          } />
      </div>
    </div>
  );
}
