import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite embarque un binaire WASM : on le laisse hors du bundle serveur.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Navigation instantanée : une page déjà ouverte dans les 30 dernières secondes réapparaît sans rappel au serveur
  // (retour arrière, aller-retour dans le menu). Toute action (ajout, modification) rafraîchit quand même les données.
  experimental: { staleTimes: { dynamic: 30, static: 180 } },
  // « Calls » est devenu « Stock Picks ».
  async redirects() {
    return [
      { source: "/calls", destination: "/stock-picks", permanent: true },
      { source: "/vip", destination: "/communaute", permanent: true },
    ];
  },
};

export default nextConfig;
