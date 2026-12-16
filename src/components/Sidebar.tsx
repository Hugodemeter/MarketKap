"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

const LINKS: [string, string, string, boolean][] = [
  ["/tableau-de-bord", "Tableau de bord", "home", true],
  ["/portefeuilles", "Portefeuilles", "wallet", true],
  ["/explorer", "Explorer", "compass", false],
  ["/calls", "Calls", "megaphone", true],
];

export function Sidebar({ loggedIn }: { loggedIn: boolean }) {
  const path = usePathname();
  return (
    <nav className="side" aria-label="Navigation principale">
      <Link className="brand" href={loggedIn ? "/tableau-de-bord" : "/"} aria-label="MarketKap, accueil">M</Link>
      <ul>
        {LINKS.filter(([, , , auth]) => loggedIn || !auth).map(([href, label, icon]) => (
          <li key={href}>
            <Link href={href} aria-current={path.startsWith(href) ? "page" : undefined} title={label}>
              <Icon name={icon} size={22} /><span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
