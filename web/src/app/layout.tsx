import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { cookies } from "next/headers";
import { THEME_COLOR, THEME_COOKIE, themeOf } from "@/lib/theme";
import { RegisterSW } from "@/components/install-app";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-jakarta", display: "swap" });

const theme = async () => themeOf((await cookies()).get(THEME_COOKIE)?.value);
export async function generateMetadata(): Promise<Metadata> {
  return {
  title: { default: "ÉcoleConnect", template: "%s · ÉcoleConnect" },
  description: "Accès réservé.",
  robots: { index: false, follow: false }, // site privé : absent des moteurs de recherche
  appleWebApp: { capable: true, title: "ÉcoleConnect", statusBarStyle: (await theme()) === "dark" ? "black-translucent" : "default" },
  };
}
export async function generateViewport(): Promise<Viewport> {
  return { themeColor: THEME_COLOR[await theme()], width: "device-width", initialScale: 1 };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-theme={await theme()} className={jakarta.variable}>
      <body className="min-h-dvh antialiased"><RegisterSW />{children}</body>
    </html>
  );
}
