import { isAdvisor } from "@/lib/roles";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Sidebar } from "@/components/Sidebar";
import { AppFrame } from "@/components/AppFrame";
import { getUser } from "@/lib/auth";
import { isPremium } from "@/lib/billing";
import { unseenLive } from "@/lib/live";
import { LiveWatcher } from "@/components/LiveWatcher";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MarketKap", template: "%s · MarketKap" },
  appleWebApp: { capable: true, title: "MarketKap", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png" },
  description: "Votre portefeuille, les pépites de notre stratégie et l'analyse complète de chaque entreprise.",
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };

/** Initiales du nom : « Hugo Demeter » → « HD », « Hugo » → « H ». */
function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase() || "?";
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const premium = isPremium(user);
  const liveNew = await unseenLive(user, premium).catch(() => 0);
  return (
    <html lang="fr" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AppFrame
          loggedIn={!!user}
          nav={
            <header className="pnav">
              <Link className="pbrand" href="/"><img className="pb-logo" src="/brand/mk-logo.png" alt="" width={30} height={30} />Market<b>Kap</b></Link>
              <nav aria-label="Sections">
                <a href="/#actions">Actions</a><a href="/#offres">Offres</a><a href="/#comment">Comment ça marche</a><a href="/#avis">Avis</a>
              </nav>
              <details className="pmenu"><summary>Menu</summary><div><a href="/#actions">Actions</a><a href="/#offres">Offres</a><a href="/#comment">Comment ça marche</a><a href="/#avis">Avis</a><Link href="/connexion">Connexion</Link></div></details>
              <div className="pcta"><Link className="lh-btn ghost sm" href="/connexion">Connexion</Link><Link className="lh-btn dark sm" href="/inscription">Obtenir l&apos;accès</Link></div>
            </header>
          }
          foot={<footer className="pfoot"><span className="pbrand"><img className="pb-logo" src="/brand/mk-logo.png" alt="" width={26} height={26} />Market<b>Kap</b></span><span className="pf-l">MarketKap est un outil pédagogique. Les contenus ne constituent pas un conseil en investissement personnalisé. Investir en Bourse comporte un risque de perte en capital. Les performances passées ne préjugent pas des performances futures.</span><span>© {new Date().getFullYear()} MarketKap · Scale Investor · <Link href="/cgv">CGV</Link> · <Link href="/mentions-legales">Mentions légales</Link> · <Link href="/confidentialite">Confidentialité</Link></span></footer>}
          side={<Sidebar loggedIn={!!user} initials={user ? initialsOf(user.name) : undefined} admin={isAdvisor(user)} liveNew={liveNew} />}
          top={null}
        >
          {children}
        </AppFrame>
        {premium && <LiveWatcher />}
      </body>
    </html>
  );
}
