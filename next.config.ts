import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite embarque un binaire WASM : on le laisse hors du bundle serveur.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
