import type { MetadataRoute } from "next";

// Permet d'installer ÉcoleConnect sur l'écran d'accueil du téléphone, comme une application.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ÉcoleConnect",
    short_name: "ÉcoleConnect",
    description: "Accès réservé.",
    start_url: "/espace",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F2F6FC",
    theme_color: "#0B2545",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
