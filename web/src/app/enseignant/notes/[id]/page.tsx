import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteEvaluation, saveGrades } from "@/app/actions/scolarite";
import { ConfirmAction, Form, Submit } from "@/components/form";
import { Empty, PageHeader } from "@/components/ui";
import { classStudents } from "@/lib/class-students";
import { EVAL_SELECT, fmtDay, fmtNum, GRADE_STATUS, type Evaluation, type Grade } from "@/lib/scolarite";
import { teacherContext } from "../../distance-data";
import { StudentNo } from "@/components/student-no";

export const metadata = { title: "Saisie des notes" };

export default async function GradeEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await teacherContext();
  if (!me) return <Empty>Votre fiche enseignant n&apos;est pas encore reliée à votre compte.</Empty>;
  const { data } = await supabase.from("evaluations").select(EVAL_SELECT + ", classes(name)").eq("id", id).eq("teacher_id", me.id).maybeSingle();
  if (!data) notFound();
  const ev = data as unknown as Evaluation & { classes: { name: string } };
  const [students, { data: gr }, { data: st }] = await Promise.all([
    classStudents(supabase, ev.class_id),
    supabase.from("grades").select("evaluation_id, student_id, value, status, comment").eq("evaluation_id", id),
    supabase.rpc("evaluation_stats", { p_ids: [id] }),
  ]);
  const grades = new Map(((gr ?? []) as Grade[]).map((g) => [g.student_id, g]));
  const s = ((st ?? []) as { class_avg: number; class_min: number; class_max: number; graded: number }[])[0];

  return (
    <>
      <Link href="/enseignant/notes" className="link text-sm">← Toutes mes évaluations</Link>
      <PageHeader title={ev.title} subtitle={`${ev.classes.name} · ${ev.subjects?.name} · ${fmtDay(ev.eval_date)} · noté sur ${fmtNum(ev.out_of, 0)} · coef. ${fmtNum(ev.coefficient)}`}
        actions={<ConfirmAction action={deleteEvaluation} hidden={{ id }} label="Supprimer l'évaluation" confirmLabel="Supprimer avec ses notes" />} />
      {s && s.graded > 0 && (
        <div className="mb-5 grid gap-4 sm:grid-cols-4">
          <div className="card"><p className="text-sm text-slate-500">Moyenne de la classe</p><p className="mt-1 text-2xl font-bold text-navy tabular-nums">{fmtNum(s.class_avg)}</p></div>
          <div className="card"><p className="text-sm text-slate-500">Plus basse</p><p className="mt-1 text-2xl font-bold text-navy tabular-nums">{fmtNum(s.class_min)}</p></div>
          <div className="card"><p className="text-sm text-slate-500">Plus haute</p><p className="mt-1 text-2xl font-bold text-navy tabular-nums">{fmtNum(s.class_max)}</p></div>
          <div className="card"><p className="text-sm text-slate-500">Notes saisies</p><p className="mt-1 text-2xl font-bold text-navy tabular-nums">{s.graded} / {students.length}</p></div>
        </div>
      )}
      {!students.length ? <Empty>Aucun élève inscrit dans cette classe.</Empty> : (
        <Form action={saveGrades} className="card p-0">
          <input type="hidden" name="evaluation_id" value={id} />
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Élève</th><th className="w-36">Note /{fmtNum(ev.out_of, 0)}</th><th className="w-40">Statut</th><th>Appréciation (facultatif)</th></tr></thead>
              <tbody>
                {students.map((st) => {
                  const g = grades.get(st.id);
                  return (
                    <tr key={st.id}>
                      <td className="font-medium text-navy">{st.last_name.toUpperCase()} {st.first_name}<StudentNo value={st.matricule} /></td>
                      <td>
                        <label className="sr-only" htmlFor={`n-${st.id}`}>Note de {st.first_name} {st.last_name}</label>
                        <input id={`n-${st.id}`} name={`note_${st.id}`} inputMode="decimal" defaultValue={g?.value ?? ""} className="input py-1.5 text-right tabular-nums" placeholder="–" />
                      </td>
                      <td>
                        <label className="sr-only" htmlFor={`s-${st.id}`}>Statut</label>
                        <select id={`s-${st.id}`} name={`statut_${st.id}`} defaultValue={g?.status ?? "note"} className="input py-1.5">
                          {Object.entries(GRADE_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </td>
                      <td>
                        <label className="sr-only" htmlFor={`c-${st.id}`}>Appréciation</label>
                        <input id={`c-${st.id}`} name={`commentaire_${st.id}`} defaultValue={g?.comment ?? ""} maxLength={300} className="input py-1.5" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4">
            <p className="text-xs text-slate-500">Une case vide avec le statut « Note » = pas encore noté. Les virgules sont acceptées (12,5).</p>
            <Submit>Enregistrer les notes</Submit>
          </div>
        </Form>
      )}
    </>
  );
}
