import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";
import { ALL_STAFF } from "@/lib/staff";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin", ALL_STAFF);
  return <Shell space="admin">{children}</Shell>;
}
