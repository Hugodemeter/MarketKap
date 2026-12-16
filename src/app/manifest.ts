import type { MetadataRoute } from "next";

/** Application installable sur l'écran d'accueil du téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MarketKap",
    short_name: "MarketKap",
    description: "Votre portefeuille, les pépites de la méthode Scale Investor et l'analyse complète de chaque entreprise.",
    start_url: "/tableau-de-bord",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
