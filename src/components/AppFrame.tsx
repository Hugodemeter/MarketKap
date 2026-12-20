"use client";
import { usePathname } from "next/navigation";

const PUBLIC = ["/", "/connexion", "/inscription", "/cgv", "/mentions-legales", "/confidentialite"];

type P = { loggedIn: boolean; nav: React.ReactNode; foot: React.ReactNode; side: React.ReactNode; top: React.ReactNode; children: React.ReactNode };

/** Visiteur non connecté sur l'accueil ou les pages de connexion : site public. Partout ailleurs : l'application, avec le menu à gauche. */
export function AppFrame({ loggedIn, nav, foot, side, top, children }: P) {
  const path = usePathname();
  if (!loggedIn && PUBLIC.includes(path)) return <div className="public">{nav}<main>{children}</main>{foot}</div>;
  // Écran d'accueil après inscription : plein écran, sans menu.
  if (path === "/bienvenue") return <main className="bare">{children}</main>;
  // Tunnel de paiement : pleine page avec sa propre barre d'étapes, connecté ou non.
  if (path === "/abonnement/choix" || path === "/abonnement/compte") return <main className="bare tn-bare">{children}</main>;
  return (
    <div className="shell">
      {side}
      <div className="mainc">
        {top}
        <main>{children}</main>
        <footer>Les informations affichées ne constituent pas un conseil en investissement. · <a href="/cgv">CGV</a> · <a href="/mentions-legales">Mentions légales</a> · <a href="/confidentialite">Confidentialité</a></footer>
      </div>
    </div>
  );
}
