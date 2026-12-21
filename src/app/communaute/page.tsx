import Link from "next/link";
import { requireMember, isPremium, isVip } from "@/lib/billing";
import { Icon } from "@/components/Icon";

export const metadata = { title: "Communauté" };
export const dynamic = "force-dynamic";

/** Lien d'accès au Discord (page Whop du produit, qui relie le compte Discord et donne le rôle). Telegram : facultatif. */
const DISCORD_URL = process.env.COMMUNITY_DISCORD_URL || "";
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

const SALONS: [string, string, "all" | "premium" | "vip"][] = [
  ["megaphone", "Annonces", "all"],
  ["pulse", "Stock pick du jour", "premium"],
  ["chat", "Questions à l'équipe", "premium"],
  ["hash", "Discussions libres", "premium"],
  ["hash", "Salon VIP", "vip"],
  ["hash", "Lives mensuels", "vip"],
];

/** Communauté privée sur Discord (Premium et VIP). L'accès est géré par Whop : rôle donné au paiement, retiré à la résiliation. */
export default async function Communaute() {
  const user = await requireMember();
  const member = isPremium(user);
  const vip = isVip(user);
  return (
    <div className="wrap cm-wrap">
      <section className="cm-hero">
        <span className="cm-tag">{member ? (vip ? "Inclus avec ton offre VIP" : "Inclus avec ton offre Premium") : "Réservé aux membres Premium et VIP"}</span>
        <h1>Ta communauté privée est sur <em>Discord</em></h1>
        <p>Échange avec les autres membres, suis chaque stock pick en direct et pose tes questions à l&apos;équipe. L&apos;accès est géré par ton abonnement : rien à configurer.</p>
        <div className="cm-cta">
          {!member ? (
            <Link className="cm-btn" href="/abonnement"><Icon name="spark" size={17} />Débloquer la communauté</Link>
          ) : DISCORD_URL ? (
            <>
              <a className="cm-btn" href={DISCORD_URL} target="_blank" rel="noopener noreferrer"><DiscordLogo />Rejoindre sur Discord</a>
              {TELEGRAM_URL && <a className="cm-btn ghost" href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer"><TelegramLogo />Préférer Telegram</a>}
            </>
          ) : (
            <span className="cm-soon">Le lien d&apos;accès arrive très bientôt.</span>
          )}
        </div>
      </section>

      <div className="cm-grid">
        <section className="panel cm-steps">
          <h2>Comment ça marche</h2>
          <ol>
            <li><i>1</i><div><b>Clique sur « Rejoindre sur Discord »</b><span>Tu passes par ton espace Whop, déjà relié à ton abonnement MarketKap.</span></div></li>
            <li><i>2</i><div><b>Connecte ton compte Discord</b><span>Une seule fois. Whop te donne automatiquement le rôle Premium ou VIP.</span></div></li>
            <li><i>3</i><div><b>Les salons s&apos;ouvrent</b><span>Si tu résilies, l&apos;accès se ferme tout seul. Si tu reprends, il revient.</span></div></li>
          </ol>
        </section>
        <section className="panel cm-salons">
          <h2>Ce qui t&apos;attend</h2>
          <ul>
            {SALONS.map(([icon, name, tier]) => (
              <li key={name}>
                <span className="cm-ic">{icon === "hash" ? "#" : <Icon name={icon} size={15} />}</span>{name}
                <em className={`cm-tier ${tier}`}>{tier === "all" ? "Tous" : tier === "vip" ? "VIP" : "Premium"}</em>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="mute sm cm-note">Les échanges de la communauté ne constituent pas un conseil en investissement.</p>
    </div>
  );
}
