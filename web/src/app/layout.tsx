import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { RegisterSW } from "@/components/install-app";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: { default: "ÉcoleConnect", template: "%s · ÉcoleConnect" },
  description: "Accès réservé.",
  robots: { index: false, follow: false }, // site privé : absent des moteurs de recherche
  appleWebApp: { capable: true, title: "ÉcoleConnect", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#05070F", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={jakarta.variable}>
      <body className="min-h-dvh antialiased"><RegisterSW />{children}</body>
    </html>
  );
}
