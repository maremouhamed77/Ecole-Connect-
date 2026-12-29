import { redirect } from "next/navigation";
import { FamilyFinances } from "@/components/family-finances";
import { requireRole } from "@/lib/auth";
import { isAdultSchool } from "@/lib/terms";

export const metadata = { title: "Frais de scolarité" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { active } = await requireRole("student");
  if (!isAdultSchool(active.school_type)) redirect("/eleve"); // au collège et au lycée, les frais regardent les parents/tuteurs
  return <FamilyFinances role="student" searchParams={searchParams} />;
}
