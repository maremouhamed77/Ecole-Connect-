import Link from "next/link";
import { saveSubject } from "@/app/admin/actions";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { currentYear } from "@/lib/school";

export const metadata = { title: "Matières" };

type Row = { id: string; code: string; name: string; archived: boolean };
type Given = { subject_id: string; teacher_id: string | null; teachers: { first_name: string; last_name: string } | null };

export default async function Subjects() {
  const { supabase, schoolId } = await requireRole("admin");
  const year = await currentYear(supabase, schoolId);
  const [{ data }, { data: cs }] = await Promise.all([
    supabase.from("subjects").select("id, code, name, archived").eq("school_id", schoolId).order("archived").order("name"),
    year ? supabase.from("class_subjects").select("subject_id, teacher_id, teachers(first_name, last_name), classes!inner(academic_year_id, archived)")
      .eq("school_id", schoolId).eq("classes.academic_year_id", year.id).eq("classes.archived", false) : Promise.resolve({ data: [] }),
  ]);
  const subjects = (data ?? []) as Row[], given = (cs ?? []) as unknown as Given[];
  return (
    <>
      <PageHeader title="Matières" subtitle="Chaque matière a un code, repris sur la fiche des élèves. Ouvrez une matière pour voir et affecter ses professeurs." />
      <section className="card mb-6">
        <h2 className="mb-3 font-semibold text-navy">Ajouter une matière</h2>
        <Form action={saveSubject} className="grid gap-3 sm:grid-cols-4" resetOnSuccess>
          <Field name="name" label="Nom" required placeholder="ex. Mathématiques" className="sm:col-span-2" />
          <Field name="code" label="Code" placeholder="automatique" hint="Laissez vide : il est attribué tout seul." />
          <div className="sm:pt-6"><Submit>Ajouter</Submit></div>
        </Form>
      </section>
      {!subjects.length ? <Empty>Aucune matière pour le moment.</Empty> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.map((s) => {
            const mine = given.filter((g) => g.subject_id === s.id), without = mine.filter((g) => !g.teacher_id).length;
            const names = [...new Map(mine.filter((g) => g.teachers).map((g) => [g.teacher_id, `${g.teachers!.first_name} ${g.teachers!.last_name.toUpperCase()}`])).values()];
            return (
              <li key={s.id}>
                <Link href={`/admin/matieres/${s.id}`} className="card flex h-full flex-col gap-2 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
                  <span className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-sky-100 px-2.5 py-1 font-mono text-sm font-bold text-navy">{s.code}</span>
                    <span className="text-xs text-slate-500">{mine.length} classe{mine.length > 1 ? "s" : ""}</span>
                  </span>
                  <span className="font-semibold text-navy">{s.name}</span>
                  <span className="text-sm text-slate-600">{names.length ? names.slice(0, 3).join(", ") + (names.length > 3 ? ` et ${names.length - 3} de plus` : "") : "Aucun professeur affecté"}</span>
                  {(s.archived || without > 0) && <span className="mt-auto flex flex-wrap gap-2">
                    {s.archived && <Badge tone="red">Archivée</Badge>}
                    {without > 0 && <Badge tone="amber">{without} classe{without > 1 ? "s" : ""} sans professeur</Badge>}
                  </span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
