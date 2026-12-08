import type { SupabaseClient } from "@supabase/supabase-js";
import { fmtDate } from "@/lib/format";

/** Fiche scolaire d'un élève vue par lui-même ou par son parent (lecture seule, filtrée par RLS). */
export async function ChildCard({ supabase, student }: {
  supabase: SupabaseClient;
  student: { id: string; first_name: string; last_name: string; matricule: string; birth_date: string | null };
}) {
  const { data: enr } = await supabase.from("enrollments").select("class_id, classes(name, room), academic_years(label, is_current)")
    .eq("student_id", student.id).eq("status", "actif");
  const current = (enr ?? []).find((e) => (e.academic_years as unknown as { is_current: boolean }).is_current);
  const { data: cs } = current
    ? await supabase.from("class_subjects").select("id, coefficient, subjects(name), teachers(first_name, last_name)").eq("class_id", current.class_id)
    : { data: [] };
  const rows = (cs ?? []) as unknown as { id: string; coefficient: number; subjects: { name: string }; teachers: { first_name: string; last_name: string } | null }[];
  rows.sort((a, b) => b.coefficient - a.coefficient);
  const cl = current?.classes as unknown as { name: string; room: string | null } | undefined;
  return (
    <section className="card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-navy">{student.first_name} {student.last_name.toUpperCase()}</h2>
          <p className="text-sm text-slate-500">Matricule {student.matricule} · né(e) le {fmtDate(student.birth_date)}</p>
        </div>
        <div className="rounded-lg bg-sky-100 px-3 py-2 text-right">
          <p className="text-xs text-slate-500">Classe {(current?.academic_years as unknown as { label: string } | undefined)?.label ?? ""}</p>
          <p className="font-bold text-navy">{cl?.name ?? "Non affecté"}</p>
        </div>
      </div>
      {rows.length > 0 && (
        <table className="table mt-4">
          <thead><tr><th>Matière</th><th>Coef.</th><th>Enseignant</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{r.subjects.name}</td><td>{r.coefficient}</td>
                <td>{r.teachers ? `${r.teachers.first_name} ${r.teachers.last_name.toUpperCase()}` : "—"}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
        {["Notes et moyennes", "Absences", "Bulletins PDF"].map((x) => (
          <div key={x} className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-slate-400">{x} : bientôt disponible</div>
        ))}
      </div>
    </section>
  );
}
