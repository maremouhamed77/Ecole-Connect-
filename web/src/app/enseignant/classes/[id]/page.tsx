import { DelegatesBox } from "@/components/delegates-box";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { fmtDate } from "@/lib/format";

export default async function TeacherClass({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, schoolId, user, active } = await requireRole("teacher");
  const { data: me } = await supabase.from("teachers").select("id").eq("school_id", schoolId).eq("user_id", user.id).maybeSingle();
  if (!me) notFound();
  const { data: mine } = await supabase.from("class_subjects").select("coefficient, subjects(name), classes(name, room)").eq("class_id", id).eq("teacher_id", me.id);
  if (!mine?.length) notFound(); // pas une classe de cet enseignant
  const { data: enr } = await supabase.from("enrollments").select("students(id, matricule, first_name, last_name, gender, birth_date)").eq("class_id", id).eq("status", "actif");
  const students = ((enr ?? []).map((e) => e.students) as unknown as { id: string; matricule: string; first_name: string; last_name: string; gender: string | null; birth_date: string | null }[])
    .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
  const cl = mine[0].classes as unknown as { name: string; room: string | null };
  return (
    <>
      <Link href="/enseignant" className="link text-sm">← Mes classes</Link>
      <PageHeader title={cl.name} subtitle={`${mine.map((m) => `${(m.subjects as unknown as { name: string }).name} (coef. ${m.coefficient})`).join(", ")} · ${students.length} élèves`} />
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>#</th><th>Nom et prénom</th><th>Matricule</th><th className="hidden sm:table-cell">Sexe</th><th className="hidden sm:table-cell">Naissance</th></tr></thead>
          <tbody>
            {students.map((s, i) => (
              <tr key={s.id}><td>{i + 1}</td><td className="font-medium">{s.last_name.toUpperCase()} {s.first_name}</td>
                <td className="font-mono text-xs">{s.matricule}</td><td className="hidden sm:table-cell">{s.gender ?? "—"}</td>
                <td className="hidden sm:table-cell">{fmtDate(s.birth_date)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <DelegatesBox supabase={supabase} classId={id} students={students} schoolType={active.school_type} />
    </>
  );
}
