import Link from "next/link";
import { StudentForm } from "@/components/student-form";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { classOptions, currentYear } from "@/lib/school";

export const metadata = { title: "Nouvel élève" };

export default async function NewStudent() {
  const { supabase, schoolId } = await requireRole("admin");
  const year = await currentYear(supabase, schoolId);
  const classes = await classOptions(supabase, schoolId, year?.id);
  return (
    <>
      <Link href="/admin/eleves" className="link text-sm">← Élèves</Link>
      <PageHeader title="Ajouter un élève" subtitle="Les champs marqués * sont obligatoires." />
      <div className="card"><StudentForm classes={classes} /></div>
    </>
  );
}
