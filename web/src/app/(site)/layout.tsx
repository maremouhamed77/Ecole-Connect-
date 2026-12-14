import { MotionProvider } from "@/components/motion";
import { SiteFooter, SiteHeader } from "@/components/site";
import { ScrollTop } from "@/components/quick-nav";
import { createClient } from "@/lib/supabase/server";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (
    <MotionProvider>
      {/* Sans JavaScript, le contenu reste visible (aucune animation). */}
      <noscript><style>{`[style*="opacity:0"],[style*="opacity: 0"]{opacity:1!important;transform:none!important}`}</style></noscript>
      <div className="bg-white">
        <SiteHeader loggedIn={!!data?.claims} />
        <main>{children}</main>
        <SiteFooter />
        <ScrollTop className="bottom-5" />
      </div>
    </MotionProvider>
  );
}
