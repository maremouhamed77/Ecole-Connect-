import type { NextConfig } from "next";

// Application authentifiée : rendu dynamique classique (pas de Cache Components),
// chaque page lit la session Supabase à la requête.
const nextConfig: NextConfig = {
  cacheComponents: false,
  // Anciennes pages publiques d'inscription : tout passe maintenant par l'accueil.
  redirects: async () => [
    { source: "/connexion/:path*", destination: "/", permanent: false },
    { source: "/activation", destination: "/", permanent: false },
    { source: "/espaces/:path*", destination: "/", permanent: false },
    { source: "/inscription/:path*", destination: "/", permanent: false },
  ],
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
