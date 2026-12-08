import { Shell } from "@/components/shell";
import { requireSuperAdmin } from "@/lib/auth";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireSuperAdmin();
  return <Shell space="super">{children}</Shell>;
}
