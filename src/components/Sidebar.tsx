"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

const LINKS: [string, string, string, boolean, string][] = [
  ["/tableau-de-bord", "Tableau de bord", "home", true, "Accueil"],
  ["/portefeuilles", "Portefeuilles", "wallet", true, "Portefeuille"],
  ["/explorer", "Découvrir", "compass", false, "Découvrir"],
  ["/stock-picks", "Stock Picks", "megaphone", true, "Picks"],
  ["/screener", "Screener", "filter", true, "Screener"],
  ["/notre-portefeuille", "Notre portefeuille", "pulse", true, "Live"],
  ["/communaute", "Communauté", "chat", true, "Chat"],
];

export function Sidebar({ loggedIn, initials, admin, liveNew = 0 }: { loggedIn: boolean; initials?: string; admin?: boolean; liveNew?: number }) {
  const path = usePathname();
  return (
    <nav className="side" aria-label="Navigation principale">
      <Link className="brand" href={loggedIn ? "/tableau-de-bord" : "/"} aria-label="MarketKap, accueil">M</Link>
      <ul>
        {LINKS.filter(([, , , auth]) => loggedIn || !auth).map(([href, label, icon, , short]) => (
          <li key={href} className={href === "/notre-portefeuille" || href === "/screener" ? "no-m" : undefined}>
            <Link href={href} aria-current={path.startsWith(href) ? "page" : undefined} title={label}>
              <Icon name={icon} size={22} /><span>{label}</span><small>{short}</small>
              {href === "/notre-portefeuille" && liveNew > 0 && <em className="nbadge" aria-label={`${liveNew} nouveau${liveNew > 1 ? "x" : ""} mouvement${liveNew > 1 ? "s" : ""}`}>{liveNew > 9 ? "9+" : liveNew}</em>}
            </Link>
          </li>
        ))}
        {admin && (
          <li>
            <Link href="/admin" aria-current={path.startsWith("/admin") ? "page" : undefined} title="Admin">
              <Icon name="target" size={22} /><span>Admin</span><small>Admin</small>
            </Link>
          </li>
        )}
        {loggedIn && initials && (
          <li className="me-m">
            <Link href="/parametres" aria-current={path.startsWith("/parametres") ? "page" : undefined} title="Paramètres du compte">
              <i className="me-i">{initials}</i><span>Paramètres</span><small>Compte</small>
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
