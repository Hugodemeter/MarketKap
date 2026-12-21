import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { isPremium, payProvider, welcomeEligible } from "@/lib/billing";
import { PREMIUM, WELCOME, euro, perDay, welcomePrice } from "@/lib/offers";

export const metadata = { title: "Bienvenue" };

const ico = (d: string) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />
);
const CUP = '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 2.5v3M12 2.5v3"/>';
/** Avantages mis en avant : seulement ce qui est déjà disponible dans Premium. */
const PERKS = [
  { icon: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 6-7"/><path d="M15 6h5v5"/>', title: "Une nouvelle opportunité chaque jour", text: "Les actions à fort potentiel, repérées pour toi." },
  { icon: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', title: "Nos achats et ventes en direct", text: "Une alerte dès qu'on agit, avec le prix." },
  { icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".5"/>', title: "Notre thèse et l'objectif de cours", text: "Tu comprends chaque choix en 2 minutes." },
  { icon: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5Z"/><path d="M9 11h7M9 14h4"/>', title: "La communauté privée", text: "Tu échanges avec les membres et notre équipe." },
];

/** Juste après l'inscription : offre de bienvenue (-50 % sur le 1er mois de Premium), ou on continue en gratuit. */
export default async function Bienvenue() {
  const user = await getUser();
  if (!user) redirect("/inscription");
  if (isPremium(user) || !welcomeEligible(user)) redirect("/tableau-de-bord");
  const first = user.name.trim().split(/\s+/)[0];
  const until = new Date(new Date(user.createdAt).getTime() + WELCOME.days * 86400_000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });
  return (
    <div className="wb">
      <header className="wb-top">
        <span className="pbrand"><img className="pb-logo" src="/brand/mk-logo.png" alt="" width={30} height={30} />Market<b>Kap</b></span>
        <Link className="wb-skip" href="/tableau-de-bord">Continuer en gratuit</Link>
      </header>
      <div className="wb-in">
        <h1>Bienvenue {first}.<br /><em>On t&apos;offre <span style={{ whiteSpace: "nowrap" }}>-{WELCOME.percent}&nbsp;%.</span></em></h1>
        <p className="wb-sub">Notre cadeau pour te souhaiter la bienvenue dans Premium.</p>
        <div className="wb-grid">
          <section className="wb-offer" aria-label="Offre de bienvenue Premium">
            <div className="wb-al" aria-label="Exemple d'alerte d'achat envoyée aux membres">
              <img src="/brand/mk-logo.png" alt="" width={34} height={34} />
              <span><small>28 avril</small>Alerte d&apos;achat : <b>PANW</b></span>
              <strong>+169 %</strong>
            </div>
            <div className="wb-k"><span>Premium</span><span className="wb-pct">-{WELCOME.percent} %</span></div>
            <div className="wb-price"><b>{euro(perDay(welcomePrice(PREMIUM)))}</b><span><s>{euro(PREMIUM.daily)}</s>par jour</span></div>
            <p className="wb-cafe">{ico(CUP)}Moins qu&apos;un café par jour</p>
            <p className="wb-bill"><b>{euro(welcomePrice(PREMIUM))} aujourd&apos;hui</b> au lieu de {euro(PREMIUM.monthly)}, puis {euro(PREMIUM.monthly)} par mois dès le 2e mois. Sans engagement.</p>
            <Link className="wb-go" href="/abonnement/choix?offre=premium&periode=mensuel">Profiter de l&apos;offre<i aria-hidden="true">→</i></Link>
            <p className="wb-until">Offre valable jusqu&apos;au {until}, une seule fois.</p>
          </section>
          <ul className="wb-perks">
            {PERKS.map((p) => <li key={p.title}><i>{ico(p.icon)}</i><div><b>{p.title}</b><span>{p.text}</span></div></li>)}
          </ul>
        </div>
        <p className="wb-foot">Paiement sécurisé par {payProvider()}. Les performances passées ne préjugent pas des performances futures. Investir comporte un risque de perte en capital.</p>
      </div>
    </div>
  );
}
