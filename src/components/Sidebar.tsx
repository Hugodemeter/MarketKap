"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LUKE_HIDDEN } from "@/lib/features";
import { Icon, IconFull } from "./Icon";

// Sur téléphone : ces entrées puis Profil, icônes seules (Hugo, 22/12). Admin s'ouvre depuis Profil.
const LINKS: [string, string, string, boolean][] = [
  ["/tableau-de-bord", "Tableau de bord", "home", true],
  ["/portefeuilles", "Portefeuilles", "wallet", true],
  ["/explorer", "Découvrir", "compass", false],
  ["/stock-picks", "Alertes", "bell", true],
  ["/communaute", "Communauté", "bubbles", true],
  ["/ask-luke", "Ask Luke", "chat", true],
];

/** Masqués du menu partout : Ask Luke suit le réglage de src/lib/features.ts. */
const HIDDEN = LUKE_HIDDEN ? ["/ask-luke"] : [];

/** Absents du menu sur téléphone, visibles sur ordinateur : Portefeuilles y est réuni avec l'accueil, Ask Luke n'y a pas de place. */
const DESKTOP_ONLY = ["/portefeuilles", "/ask-luke"];

export function Sidebar({ loggedIn, initials, admin, liveNew = 0 }: { loggedIn: boolean; initials?: string; admin?: boolean; liveNew?: number }) {
  const path = usePathname();
  return (
    <nav className="side" aria-label="Navigation principale">
      <Link className="brand" href={loggedIn ? "/tableau-de-bord" : "/"} aria-label="MarketKap, accueil"><img src="/brand/mk-logo.png" alt="" width={46} height={46} /></Link>
      <ul>
        {LINKS.filter(([href, , , auth]) => !HIDDEN.includes(href) && (loggedIn || !auth)).map(([href, label, icon]) => (
          <li key={href} className={DESKTOP_ONLY.includes(href) ? "no-m" : undefined}>
            <Link href={href} aria-current={path.startsWith(href) ? "page" : undefined} title={label} aria-label={href === "/stock-picks" && liveNew > 0 ? `${label}, ${liveNew} nouveau${liveNew > 1 ? "x" : ""} mouvement${liveNew > 1 ? "s" : ""}` : label}>
              <Icon name={icon} size={22} /><IconFull name={icon} size={22} /><span>{label}</span>
              {href === "/stock-picks" && liveNew > 0 && <em className="nbadge" aria-hidden="true">{liveNew > 9 ? "9+" : liveNew}</em>}
            </Link>
          </li>
        ))}
        {admin && (
          <li className="no-m">
            <Link href="/admin" aria-current={path.startsWith("/admin") ? "page" : undefined} title="Admin">
              <Icon name="target" size={22} /><span>Admin</span>
            </Link>
          </li>
        )}
        {loggedIn && initials && (
          <li className="me-m">
            <Link href="/parametres" aria-current={path.startsWith("/parametres") || path.startsWith("/admin") ? "page" : undefined} title="Profil" aria-label="Profil">
              <i className="me-i">{initials}</i>
            </Link>
          </li>
        )}
      </ul>
      {loggedIn && initials ? (
        <Link className="me" href="/parametres" aria-current={path.startsWith("/parametres") ? "page" : undefined} title="Paramètres du compte" aria-label="Paramètres du compte">
          <i className="me-i">{initials}</i><span>Paramètres</span>
        </Link>
      ) : !loggedIn ? (
        <Link className="me" href="/connexion" title="Connexion" aria-label="Connexion"><Icon name="logout" size={20} /><span>Connexion</span></Link>
      ) : null}
    </nav>
  );
}
