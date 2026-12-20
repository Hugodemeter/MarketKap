import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite embarque un binaire WASM : on le laisse hors du bundle serveur.
  serverExternalPackages: ["@electric-sql/pglite"],
  // « Calls » est devenu « Stock Picks ».
  async redirects() {
    return [
      { source: "/calls", destination: "/stock-picks", permanent: true },
      { source: "/vip", destination: "/communaute", permanent: true },
    ];
  },
};

export default nextConfig;
