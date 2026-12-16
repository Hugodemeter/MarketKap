import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { market } from "@/lib/market";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Boussole", template: "%s · Boussole" },
  description: "Suivez vos portefeuilles et analysez chaque action : graphiques, fondamentaux, ratios et valorisation.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        {market.id === "demo" && (
          <div className="banner">Mode démonstration : entreprises et chiffres fictifs. Ajoutez une clé EODHD_API_KEY (ou FMP_API_KEY) pour les données réelles.</div>
        )}
        <Header />
        <main>{children}</main>
        <footer className="band">
          <div className="wrap">Les informations affichées ne constituent pas un conseil en investissement.</div>
        </footer>
      </body>
    </html>
  );
}
