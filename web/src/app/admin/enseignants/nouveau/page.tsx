import Link from "next/link";
import { TeacherForm } from "@/components/teacher-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Nouvel enseignant" };
export default function NewTeacher() {
  return (
    <>
      <Link href="/admin/enseignants" className="link text-sm">← Enseignants</Link>
      <PageHeader title="Ajouter un enseignant" />
      <div className="card"><TeacherForm /></div>
    </>
  );
}
