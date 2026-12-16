import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { AppFrame } from "@/components/AppFrame";
import { getUser } from "@/lib/auth";
import { market } from "@/lib/market";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MarketKap", template: "%s · MarketKap" },
  appleWebApp: { capable: true, title: "MarketKap", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png" },
  description: "Votre portefeuille, les pépites de notre stratégie et l'analyse complète de chaque entreprise.",
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  return (
    <html lang="fr" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AppFrame
          loggedIn={!!user}
          nav={
            <header className="pnav">
              <Link className="pbrand" href="/"><span className="brand">M</span>MarketKap</Link>
              <nav aria-label="Sections">
                <a href="/#methode">La méthode</a><a href="/#offre">L&apos;offre</a><a href="/#calls">Nos calls</a><a href="/#questions">Questions</a>
              </nav>
              <div className="pcta"><Link href="/connexion">Connexion</Link><Link className="btn acc" href="/inscription">Commencer</Link></div>
            </header>
          }
          foot={<footer className="pfoot"><span>© {new Date().getFullYear()} MarketKap · Scale Investor</span><span>Les informations publiées ne constituent pas un conseil en investissement personnalisé. Investir comporte un risque de perte en capital.</span></footer>}
          side={<Sidebar loggedIn={!!user} />}
          top={<>
            {market.id === "catalog" && <div className="banner">Version de test : 6 000 vraies actions avec cours publics gratuits. Données complètes dès l&apos;ajout de la clé EODHD.</div>}
            <Header />
          </>}
        >
          {children}
        </AppFrame>
      </body>
    </html>
  );
}
