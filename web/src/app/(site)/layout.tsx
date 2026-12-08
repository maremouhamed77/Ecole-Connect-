import { SiteFooter, SiteHeader } from "@/components/site";
import { createClient } from "@/lib/supabase/server";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (
    <div className="bg-white">
      <SiteHeader loggedIn={!!data?.claims} />
      <main>{children}</main>
      <SiteFooter />
    </div>
  );
}
