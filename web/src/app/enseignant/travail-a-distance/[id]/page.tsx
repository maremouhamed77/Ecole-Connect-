import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteWork, giveFeedback } from "@/app/actions/distance";
import { WORK_SELECT, WorkCard } from "@/components/distance";
import { ConfirmAction, Form, Submit } from "@/components/form";
import { Badge, PageHeader } from "@/components/ui";
import { fmtShort, workStatus, WORK_LABEL, WORK_TONE, type WorkRow } from "@/lib/distance";
import { teacherContext } from "../../distance-data";
import { StudentNo } from "@/components/student-no";

export const metadata = { title: "Travaux rendus" };

type Sub = { id: string; student_id: string; body: string | null; link_url: string | null; submitted_at: string; feedback: string | null; feedback_at: string | null };

export default async function WorkDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await teacherContext();
  if (!me) notFound();
  const { data } = await supabase.from("assignments").select(WORK_SELECT).eq("id", id).eq("teacher_id", me.id).maybeSingle();
  if (!data) notFound();
  const w = data as unknown as WorkRow;
  const [{ data: enr }, { data: subs }] = await Promise.all([
    supabase.from("enrollments").select("students(id, first_name, last_name, matricule)").eq("class_id", w.class_id).eq("status", "actif"),
    supabase.from("submissions").select("id, student_id, body, link_url, submitted_at, feedback, feedback_at").eq("assignment_id", id),
  ]);
  const byStudent = new Map(((subs ?? []) as Sub[]).map((s) => [s.student_id, s]));
  const students = ((enr ?? []).map((e) => e.students) as unknown as { id: string; first_name: string; last_name: string; matricule: string }[])
    .sort((a, b) => Number(byStudent.has(b.id)) - Number(byStudent.has(a.id)) || a.last_name.localeCompare(b.last_name));

  return (
    <>
      <Link href="/enseignant/travail-a-distance" className="link text-sm">← Travail à distance</Link>
      <PageHeader title="Travaux rendus" subtitle={`${byStudent.size} rendu(s) sur ${students.length} élèves`}
        actions={<ConfirmAction action={deleteWork} label="Supprimer le devoir" confirmLabel="Supprimer définitivement" hidden={{ id }} />} />
      <ul><WorkCard w={w} /></ul>
      <ul className="mt-6 space-y-3">
        {students.map((st) => {
          const s = byStudent.get(st.id);
          const status = workStatus(w.due_at, s);
          return (
            <li key={st.id} className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-navy">{st.last_name.toUpperCase()} {st.first_name}<StudentNo value={st.matricule} /></p>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {s && <span>rendu le {fmtShort(s.submitted_at)}</span>}
                  {s && w.due_at && new Date(s.submitted_at) > new Date(w.due_at) && <Badge tone="red">après la date limite</Badge>}
                  <Badge tone={WORK_TONE[status]}>{WORK_LABEL[status]}</Badge>
                </div>
              </div>
              {s && (
                <>
                  {s.body && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-line text-slate-700">{s.body}</p>}
                  {s.link_url && <a href={s.link_url} target="_blank" rel="noopener noreferrer" className="link mt-2 inline-block text-sm">Ouvrir le travail joint</a>}
                  <Form action={giveFeedback} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                    <input type="hidden" name="id" value={s.id} />
                    <div className="flex-1">
                      <label htmlFor={`fb-${s.id}`} className="label">Appréciation</label>
                      <textarea id={`fb-${s.id}`} name="feedback" rows={2} className="input" defaultValue={s.feedback ?? ""} placeholder="ex. Bon travail, revoyez la question 2." />
                    </div>
                    <Submit className="btn-secondary">{s.feedback ? "Modifier" : "Envoyer"}</Submit>
                  </Form>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
