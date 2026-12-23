import Link from "next/link";
import { communityDiscordUrl } from "@/lib/whop";
import { requireMember, isPremium, isVip } from "@/lib/billing";
import { Icon } from "@/components/Icon";
import { PREMIUM, euro } from "@/lib/offers";

export const metadata = { title: "Communauté" };
export const dynamic = "force-dynamic";

/** Lien d'accès au Discord (page Whop du produit, qui relie le compte Discord et donne le rôle). Telegram : facultatif. */
const TELEGRAM_URL = process.env.COMMUNITY_TELEGRAM_URL || "";

function DiscordLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.6 5.6A16 16 0 0 0 15.6 4.4l-.5 1a15 15 0 0 0-6.2 0l-.5-1a16 16 0 0 0-4 1.2C1.9 9.4 1.2 13.1 1.5 16.7a16 16 0 0 0 4.9 2.5l1-1.6c-.6-.2-1.1-.5-1.6-.8l.4-.3a11.5 11.5 0 0 0 11.6 0l.4.3c-.5.3-1 .6-1.6.8l1 1.6a16 16 0 0 0 4.9-2.5c.4-4.2-.7-7.9-2.9-11.1zM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z" />
    </svg>
  );
}

function TelegramLogo({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.4 4.2 2.9 11.4c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.4l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.5c.3-1.3-.5-1.9-1.4-1.2zM9.6 14.3l8.6-7.7-6.9 9-.3 3.2z" />
    </svg>
  );
}

const PERKS: [string, string][] = [
  ["help", "Recevoir de l'aide"],
  ["chat", "Poser tes questions à l'équipe"],
  ["users", "Discuter avec les autres membres"],
  ["trend", "Analyse poussée des actions"],
];

/** Aperçu illustratif du serveur Discord, pour que le client voie à quoi s'attendre. */
function DiscordPreview() {
  const team = <i className="t"><img src="/brand/mk-logo.png" alt="" /></i>;
  return (
    <div className="cm-pv" aria-label="Aperçu du serveur Discord MarketKap">
      <div className="cm-pv-side">
        <b>MarketKap</b>
        <span># annonces</span><span className="on"># stock-pick-du-jour</span><span># questions-équipe</span><span># discussions</span>
        <b>Actions</b>
        <span># palantir</span><span># nvidia</span>
        <b>VIP</b>
        <span># salon-vip</span><span># lives</span>
      </div>
      <div className="cm-pv-msgs">
        <div>{team}<p><b>Équipe MarketKap<em>ÉQUIPE</em></b>Le pick du jour est en ligne : thèse, chiffres et risques dans l&apos;app.</p></div>
        <div><i>JM</i><p><b>Julien M.</b>C&apos;est quoi votre objectif sur l&apos;action ?</p></div>
        <div>{team}<p><b>Équipe MarketKap<em>ÉQUIPE</em></b>On vise une croissance de +130 % (200 $) d&apos;ici les 12 prochains mois.</p></div>
        <div><i>SK</i><p><b>Sarah K.</b>Merci, très clair 👍</p></div>
      </div>
      <small className="cm-pv-cap">Exemple d&apos;échanges sur le serveur</small>
    </div>
  );
}

/** Communauté privée sur Discord (Premium et VIP). L'accès est géré par Whop : rôle donné au paiement, retiré à la résiliation.
 *  Compte gratuit : le bouton mène au paiement Premium mensuel (Hugo, 21/12). */
export default async function Communaute() {
  const user = await requireMember();
  const member = isPremium(user);
  const vip = isVip(user);
  const DISCORD_URL = member ? await communityDiscordUrl() : "";
  return (
    <div className="wrap cm-wrap">
      <section className="cm-hero">
        <div className="cm-hero-txt">
        <span className="cm-tag">{member ? (vip ? "Inclus avec ton offre VIP" : "Inclus avec ton offre Premium") : "Réservé aux membres Premium et VIP"}</span>
        <h1>Ta communauté privée est sur <em>Discord</em></h1>
        <p>Échange avec les autres membres, suis chaque stock pick en direct et pose tes questions à l&apos;équipe. L&apos;accès est géré par ton abonnement : rien à configurer.</p>
        <div className="cm-cta">
          {!member ? (
            <Link className="cm-btn" href="/abonnement/choix?offre=premium&periode=mensuel"><DiscordLogo />Rejoindre la communauté · {euro(PREMIUM.monthly)} / mois</Link>
          ) : DISCORD_URL ? (
            <>
              <a className="cm-btn" href={DISCORD_URL} target="_blank" rel="noopener noreferrer"><DiscordLogo />Rejoindre sur Discord</a>
              {TELEGRAM_URL && <a className="cm-btn ghost" href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer"><TelegramLogo />Préférer Telegram</a>}
            </>
          ) : (
            <span className="cm-soon">Le lien d&apos;accès arrive très bientôt.</span>
          )}
        </div>
        </div>
        <DiscordPreview />
      </section>

      <div className="cm-grid">
        <section className="panel cm-steps">
          <h2>Comment ça marche</h2>
          <ol>
            <li><i>1</i><div><b>Clique sur « Rejoindre sur Discord »</b></div></li>
            <li><i>2</i><div><b>Connecte ton compte Discord</b></div></li>
            <li><i>3</i><div><b>Rejoins la communauté</b></div></li>
          </ol>
        </section>
        <section className="panel cm-salons">
          <h2>Ce qui t&apos;attend</h2>
          <ul>
            {PERKS.map(([icon, name]) => (
              <li key={name}><span className="cm-ic"><Icon name={icon} size={16} /></span>{name}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
