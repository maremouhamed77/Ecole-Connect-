import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { isAdultSchool } from "@/lib/terms";

/** Pas de parents dans un établissement après le bac. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { active } = await requireRole("admin");
  if (isAdultSchool(active.school_type)) redirect("/admin");
  return children;
}
