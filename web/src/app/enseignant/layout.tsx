import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/auth";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireRole("teacher");
  return <Shell space="teacher">{children}</Shell>;
}
