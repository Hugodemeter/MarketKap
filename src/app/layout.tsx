import type { Metadata } from "next";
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
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <div className="shell">
          <Sidebar loggedIn={!!user} />
          <div className="mainc">
            {market.id === "demo" && (
              <div className="banner">Mode démonstration : entreprises et chiffres fictifs. Ajoutez une clé EODHD_API_KEY (ou FMP_API_KEY) pour les données réelles.</div>
            )}
            <Header />
            <main>{children}</main>
            <footer>Les informations affichées ne constituent pas un conseil en investissement.</footer>
          </div>
        </div>
      </body>
    </html>
  );
}
