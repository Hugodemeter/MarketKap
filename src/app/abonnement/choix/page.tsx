import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { asPeriod, baseUrl, findOffer, subscribed, welcomeEligible } from "@/lib/billing";
import { PREMIUM, VIP, WELCOME, euro, welcomePrice, type Offer } from "@/lib/offers";
import { checkProgramme, normalizeCode, whopEnabled, whopPromo, whopWelcomePromo } from "@/lib/whop";
import { monthsOf } from "@/lib/programme";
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
    price: first, suffix: " aujourd'hui", amount: first, old: euro(PREMIUM.monthly), was: euro(PREMIUM.monthly), promo: WELCOME.code,
    then: `Puis ${euro(PREMIUM.monthly)} par mois à partir du 2e mois, sans engagement.`,
  };
};

/** Avantages affichés aux clients du programme (textes de Hugo). */
const PROGRAMME_PERKS = ["Accès complet", "Accès à notre communauté", "Alertes d'opportunités chaque jour", "Alertes sur nos achats et ventes en temps réel"];

/** Clients du programme : Premium mensuel offert pendant l'essai Whop, puis plein tarif chaque mois. */
const programmeMonthly = (code: string, days: number): TunnelOption => {
  const months = monthsOf(days);
  return {
    ...monthly(PREMIUM, `Premium, ${months} mois offerts`, ""),
    price: euro(0), suffix: " aujourd'hui", amount: euro(0), old: euro(PREMIUM.monthly), badge: "Programme", code,
    perks: PROGRAMME_PERKS,
    // Texte de Hugo. La date et le montant du premier prélèvement sont annoncés par le formulaire Whop, juste en dessous.
    then: `Félicitations, en tant que membre Scale Investor, nous t'offrons un accès complet à notre plateforme gratuitement pendant ${months} mois !`,
  };
};
const CODE_MSG = {
  invalide: "Ce code n'existe pas ou n'est plus valable.",
  deja: "Tu as déjà profité de ce code.",
  indispo: "Ce code n'est pas encore actif. Réessaie un peu plus tard.",
};

/** Étape « Options et paiement » du tunnel : la page s'ouvre sur le prix cliqué (mensuel si rien n'est précisé), le compte se crée après le paiement. */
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
  // Pas un code du programme : c'est peut-être un code promo Whop, à passer au formulaire de paiement.
  const coupon = programme === "invalide" ? await whopPromo(code) : null;
  const codeError = typeof programme === "string" && !coupon ? CODE_MSG[programme] : null;
  const welcome = o.id === "premium" && !!user && welcomeEligible(user);
  const promo = welcome ? await whopWelcomePromo() : "absent";
  const plain = monthly(PREMIUM, "Rester sur Premium mensuel", "Ta formule de départ");
  const options: TunnelOption[] = free ? [free] : o.id === "vip"
    ? [annual(VIP, "Meilleure offre"), monthly(VIP, "VIP mensuel", "Ta formule de départ")]
    : [annual(PREMIUM, "Meilleure offre"), monthly(VIP, "Passer VIP", "Premium + assistant IA et suivi personnalisé"), promo === "ok" ? welcomeMonthly() : promo === "inconnu" ? { ...plain, promo: WELCOME.code } : plain];
  const summary = { premium: free ? PROGRAMME_PERKS : perks(PREMIUM).slice(0, 4), vip: perks(VIP).slice(0, 4) };
  const vipOf: Record<string, string> = free ? {} : { premium_mensuel: "vip_mensuel", premium_annuel: "vip_annuel" };
  // Un VIP annuel doit exister dans la liste pour l'interrupteur « Ajouter VIP » depuis l'annuel.
  if (o.id === "premium" && !free) options.push({ ...annual(VIP), key: "vip_annuel", title: "VIP Annuel", sub: `${euro(VIP.yearly)} par an`, badge: undefined, hidden: true });
  const amounts: Record<string, number> = { premium_mensuel: PREMIUM.monthly, premium_annuel: PREMIUM.yearly, vip_mensuel: VIP.monthly, vip_annuel: VIP.yearly };
  if (coupon) options.forEach((x, i) => {
    // Le code de bienvenue déjà appliqué d'office s'affiche déjà avec sa remise.
    if (!coupon.keys.includes(x.key) || (x.old && x.promo?.toUpperCase() === coupon.code)) return;
    // Un code tapé remplace l'offre de bienvenue : on repart du prix normal.
    const base = x.promo ? plain : x;
    if (!coupon.first) { options[i] = { ...base, promo: coupon.code }; return; }
    const full = euro(amounts[x.key]), first = euro(coupon.first(amounts[x.key])), n = coupon.times;
    const year = x.period === "annuel", each = year ? "an" : "mois";
    const next = !n ? "" : n === 1 ? `Puis ${full} par ${each} dès ${year ? "la 2e année" : "le 2e mois"}` : `Pendant ${n} ${year ? "ans" : "mois"}, puis ${full} par ${each}`;
    options[i] = {
      ...base, promo: coupon.code, price: first, amount: first, was: full, old: full, save: coupon.label,
      sub: next || base.sub, suffix: n === 1 ? (year ? " la 1re année" : " le 1er mois") : base.suffix,
      then: next ? `${next}, sans engagement.` : undefined,
    };
  });
  const wanted = `${o.id}_${asPeriod(q.periode)}`;
  const covered = coupon ? options.filter((x) => coupon.keys.includes(x.key)) : [];
  const initial = free ? free.key : covered.length && !covered.some((x) => x.key === wanted) ? (covered.find((x) => !x.hidden) ?? covered[0]).key : wanted;
  const congrats = "Félicitations, vous avez accès à une offre";
  const codeNote = free ? congrats : !coupon ? null
    : !covered.length ? `Ce code est réservé à : ${coupon.keys.map((k) => k.replace("premium_", "Premium ").replace("vip_", "VIP ")).join(", ")}.`
    : coupon.first ? congrats : `Code ${coupon.code} transmis au paiement. S'il est valable, la remise apparaît dans le formulaire.`;

  return (
    <div className="tn">
      <TunnelTop step={2} />
      <div className="tn-page">
        <div className="tn-head"><h1>{programme && typeof programme !== "string" ? `Accès offert pendant ${monthsOf(programme.days)} mois` : "Tes options"}</h1><span className="mute sm">Sans engagement · résiliable en un clic</span></div>
        <Tunnel key={`${code}-${initial}`} options={options} initial={initial} summary={summary} vipOf={vipOf} email={user?.email} returnUrl={`${await baseUrl()}/abonnement/compte`} change="/#offres" know={
        <div className="tn-know">
          {!free && (
            <form id="code" className="tn-code" action="/abonnement/choix#code">
              <label htmlFor="tn-code">Tu as un code ? Applique-le ici</label>
              <span><input id="tn-code" name="code" defaultValue={code} placeholder="Ton code" autoComplete="off" autoCapitalize="characters" required /><button className="pill-btn dark">Appliquer</button></span>
              {codeError && <p className="pay-err" role="alert">{codeError}</p>}
              {codeNote && <p className="tn-code-ok" role="status">{codeNote}</p>}
            </form>
          )}
          {free && <p className="tn-code-ok" role="status">{codeNote}</p>}
          {!user && <p className="sm mute">Déjà un compte ? <Link href={`/connexion`}>Se connecter</Link></p>}
        </div>
        } />
      </div>
    </div>
  );
}
