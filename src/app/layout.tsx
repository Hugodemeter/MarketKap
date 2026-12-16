import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { getUser } from "@/lib/auth";
import { market } from "@/lib/market";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MarketKap", template: "%s · MarketKap" },
  description: "Votre portefeuille, les pépites de notre stratégie et l'analyse complète de chaque entreprise.",
};

// Applique le thème mémorisé avant l'affichage, pour éviter un flash.
const themeScript = `try{var t=localStorage.getItem("mk.theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  return (
    <html lang="fr" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Unbounded:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        {!user ? (
          <div className="public">
            <header className="pnav">
              <Link className="pbrand" href="/"><span className="brand">M</span>MarketKap</Link>
              <nav aria-label="Sections">
                <a href="/#methode">La méthode</a><a href="/#offre">L&apos;offre</a><a href="/#calls">Nos calls</a><a href="/#questions">Questions</a>
              </nav>
              <div className="pcta"><Link href="/connexion">Connexion</Link><Link className="btn acc" href="/inscription">Commencer</Link></div>
            </header>
            <main>{children}</main>
            <footer className="pfoot"><span>© {new Date().getFullYear()} MarketKap · Scale Investor</span><span>Les informations publiées ne constituent pas un conseil en investissement personnalisé. Investir comporte un risque de perte en capital.</span></footer>
          </div>
        ) : (
        <div className="shell">
          <Sidebar loggedIn={!!user} />
          <div className="mainc">
            {market.id === "catalog" && (
              <div className="banner">Version de test : 6 000 vraies actions avec cours publics gratuits, analyses détaillées sur les entreprises de démonstration. Données complètes dès l&apos;ajout de la clé EODHD.</div>
            )}
            <Header />
            <main>{children}</main>
            <footer>Les informations affichées ne constituent pas un conseil en investissement.</footer>
          </div>
        </div>
        )}
      </body>
    </html>
  );
}
