"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ loggedIn }: { loggedIn: boolean }) {
  const path = usePathname();
  const links = [...(loggedIn ? [["/portefeuilles", "Portefeuilles"]] : []), ["/actions", "Actions"]];
  return (
    <nav className="nav">
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
