import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { asPeriod, baseUrl, findOffer, subscribed, welcomeEligible } from "@/lib/billing";
import { HOME_OFFERS, PREMIUM, VIP, WELCOME, euro, welcomePrice, type Offer } from "@/lib/offers";
import { checkProgramme, normalizeCode, whopEnabled, whopWelcomePromo } from "@/lib/whop";
import { frDate, monthsOf } from "@/lib/programme";
import { PeriodChoice } from "@/components/PeriodChoice";
import { Tunnel, type TunnelOption } from "@/components/Tunnel";
import { TunnelTop } from "@/components/TunnelTop";

export const metadata = { title: "Paiement" };

/** Mêmes textes que les cartes d'offres de l'accueil, sans la ligne « Tout ce qui est inclus… ». */
const perks = (o: Offer) => HOME_OFFERS[o.id].perks.slice(1).map((p) => p.replace(/\.$/, ""));
const PITCH = { premium: "Alertes, analyses et achats en direct", vip: "Premium + suivi personnalisé" };

function annual(o: Offer): TunnelOption {
  const pct = Math.round((1 - o.yearly / (o.monthly * 12)) * 100);
  return {
    key: `${o.id}_annuel`, offer: o.id, period: "annuel", title: o.name,
    sub: `Soit ${euro(+(o.yearly / 12).toFixed(2))} par mois`,
    price: euro(o.yearly), suffix: "par an", save: pct > 0 ? `−${pct} %` : undefined,
  };
}
const monthly = (o: Offer): TunnelOption => ({
  key: `${o.id}_mensuel`, offer: o.id, period: "mensuel", title: o.name, sub: PITCH[o.id], price: euro(o.monthly), suffix: "par mois",
});

/** Offre de bienvenue : premier mois remisé par le code promo Whop, puis plein tarif. */
const welcomeMonthly = (): TunnelOption => ({
  ...monthly(PREMIUM), sub: `-${WELCOME.percent} % sur ton premier mois`,
  price: euro(welcomePrice(PREMIUM)), suffix: "le premier mois", old: euro(PREMIUM.monthly), promo: WELCOME.code,
  then: `Puis ${euro(PREMIUM.monthly)} par mois à partir du 2e mois, sans engagement.`,
});

/** Clients du programme : Premium mensuel offert pendant l'essai Whop, puis plein tarif chaque mois. */
const programmeMonthly = (code: string, days: number): TunnelOption => {
  const first = frDate(new Date(Date.now() + days * 86400_000));
  return {
    ...monthly(PREMIUM), title: `Premium, ${monthsOf(days)} mois offerts`, sub: `Puis ${euro(PREMIUM.monthly)} par mois à partir du ${first}`,
    price: euro(0), suffix: "aujourd'hui", old: euro(PREMIUM.monthly), code,
    then: `Premier prélèvement le ${first} : ${euro(PREMIUM.monthly)}, puis ${euro(PREMIUM.monthly)} chaque mois. Ta carte est enregistrée aujourd'hui, sans être débitée. Tu peux résilier avant cette date sans rien payer.`,
  };
};
const CODE_MSG = {
  invalide: "Ce code n'est pas valable. Vérifie-le auprès de l'équipe.",
  deja: "Tu as déjà profité de ce code.",
  indispo: "Ce code n'est pas encore actif. Réessaie un peu plus tard.",
};

/** Étape « Paiement » du tunnel : l'annuel est présélectionné, le compte se crée après le paiement. */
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
  const free = programme && typeof programme !== "string" ? programmeMonthly(code, programme.days) : null;
  const codeError = typeof programme === "string" ? CODE_MSG[programme] : null;
  const welcome = o.id === "premium" && !!user && welcomeEligible(user);
  const promo = welcome ? await whopWelcomePromo() : "absent";
  const premiumMonthly = promo === "ok" ? welcomeMonthly() : promo === "inconnu" ? { ...monthly(PREMIUM), promo: WELCOME.code } : monthly(PREMIUM);
  const options: TunnelOption[] = free ? [free] : [premiumMonthly, monthly(VIP), annual(PREMIUM), annual(VIP)];
  const list = {
    premium: { title: "Ce que tu débloques", items: perks(PREMIUM) },
    vip: { title: "Tout Premium, et en plus", items: perks(VIP) },
  };

  return (
    <div className="tn">
      <TunnelTop step={2} />
      <div className="tn-page">
        <Tunnel key={free ? "programme" : "offres"} options={options} initial={free ? free.key : q.periode === "mensuel" ? `${o.id}_mensuel` : `${o.id}_annuel`} perks={list} email={user?.email} returnUrl={`${await baseUrl()}/abonnement/compte`} know={
          <>
            <ul className="tn-facts">
              <li>{user ? "Ton abonnement s'active dès le paiement." : free ? "Tu crées ton mot de passe juste après avoir enregistré ta carte." : "Tu crées ton mot de passe juste après le paiement."}</li>
              <li>Tu résilies en un clic depuis tes paramètres.</li>
            </ul>
            {!free && (
              <details className="tn-code" open={!!codeError}>
                <summary>J&apos;ai un code du programme</summary>
                <form action="/abonnement/choix">
                  <input type="hidden" name="offre" value="premium" />
                  <input name="code" aria-label="Ton code" defaultValue={code} placeholder="Ton code" autoComplete="off" autoCapitalize="characters" required /><button className="pill-btn dark">Appliquer</button>
                </form>
                {codeError && <p className="pay-err" role="alert">{codeError}</p>}
              </details>
            )}
            {!user && <p className="tn-login">Déjà un compte ? <Link href="/connexion">Se connecter</Link></p>}
          </>
        }>
          <h1>{free ? <>Active tes <em>mois offerts.</em></> : <>Choisis ta <em>formule.</em></>}</h1>
        </Tunnel>
      </div>
    </div>
  );
}
