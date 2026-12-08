import type { NextConfig } from "next";

// Application authentifiée : rendu dynamique classique (pas de Cache Components),
// chaque page lit la session Supabase à la requête.
const nextConfig: NextConfig = {
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
