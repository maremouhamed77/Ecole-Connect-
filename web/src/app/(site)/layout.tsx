import { MotionProvider } from "@/components/motion";
import { SiteFooter, SiteHeader } from "@/components/site";
import { Home, MessageCircle, PlayCircle, Tag, UserRound } from "lucide-react";
import { MobileTabBar, ScrollTop } from "@/components/quick-nav";
import { requireSuperAdmin } from "@/lib/auth";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  // Rien de commercial n'est public : ces pages servent à présenter le produit, depuis le compte Super Administrateur.
  await requireSuperAdmin();
  return (
    <MotionProvider>
      {/* Sans JavaScript, le contenu reste visible (aucune animation). */}
      <noscript><style>{`[style*="opacity:0"],[style*="opacity: 0"]{opacity:1!important;transform:none!important}`}</style></noscript>
      <div className="bg-white" data-theme="dark">
        <SiteHeader />
        <main>{children}</main>
        <div className="pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0"><SiteFooter /></div>
        <ScrollTop className="bottom-20 lg:bottom-5" />
        {/* Raccourcis toujours visibles sur téléphone */}
        <MobileTabBar items={[
          { href: "/presentation", label: "Accueil", icon: <Home size={18} aria-hidden /> },
          { href: "/super-admin", label: "Mon espace", icon: <UserRound size={18} aria-hidden /> },
          { href: "/demo", label: "Démo", icon: <PlayCircle size={18} aria-hidden /> },
          { href: "/tarifs", label: "Tarifs", icon: <Tag size={18} aria-hidden /> },
          { href: "/contact", label: "Contact", icon: <MessageCircle size={18} aria-hidden /> },
        ]} />
      </div>
    </MotionProvider>
  );
}
